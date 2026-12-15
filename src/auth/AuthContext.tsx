import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase, isSupabaseConfigured } from '@/db/supabaseClient'

export type MemberRole = 'admin' | 'organizer' | 'collaborator' | 'viewer'
type PasswordGate = 'normal' | 'change' | 'blocked'
const roles: readonly string[] = ['admin', 'organizer', 'collaborator', 'viewer']

interface AuthContextValue {
  session: Session | null
  loading: boolean
  role: MemberRole | null
  roleLoading: boolean
  roleError: boolean
  passwordGate: PasswordGate
  signIn: (email: string, password: string) => Promise<{ error: string | null }>
  signOut: () => Promise<void>
  requestPasswordReset: (email: string) => Promise<boolean>
  updatePassword: (password: string) => Promise<boolean>
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [loading, setLoading] = useState(isSupabaseConfigured)
  const [membership, setMembership] = useState<{
    userId: string; role: MemberRole | null; error: boolean; gate: PasswordGate
  } | null>(null)
  const userId = session?.user.id

  useEffect(() => {
    if (!isSupabaseConfigured) return
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, next) => {
      setSession(next)
      setLoading(false)
    })
    return () => subscription.unsubscribe()
  }, [])

  useEffect(() => {
    if (!userId) return
    let cancelled = false
    async function checkRole() {
      try {
        const gate = await supabase.rpc('password_reset_status')
        if (gate.error || !['normal', 'change', 'blocked'].includes(String(gate.data))) {
          if (!cancelled) setMembership({ userId: userId!, role: null, error: true, gate: 'blocked' })
          return
        }
        if (gate.data !== 'normal') {
          if (!cancelled) setMembership({ userId: userId!, role: null, error: false, gate: gate.data as PasswordGate })
          return
        }
        let { data, error } = await supabase.rpc('current_member_role')
        if (!error && !data) {
          const activation = await supabase.rpc('activate_my_invite')
          if (!activation.error && activation.data === true) {
            const refreshed = await supabase.rpc('current_member_role')
            data = refreshed.data
            error = refreshed.error
          }
        }
        if (cancelled) return
        setMembership({
          userId: userId!, error: Boolean(error), gate: 'normal',
          role: typeof data === 'string' && roles.includes(data) ? data as MemberRole : null,
        })
      } catch {
        if (!cancelled) setMembership({ userId: userId!, role: null, error: true, gate: 'blocked' })
      }
    }
    void checkRole()
    const onVisible = () => { if (document.visibilityState === 'visible') void checkRole() }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      cancelled = true
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [userId])

  async function signIn(email: string, password: string) {
    try {
      const { error } = await supabase.auth.signInWithPassword({ email, password })
      return { error: error ? 'Accesso non riuscito. Controlla le credenziali o riprova.' : null }
    } catch { return { error: 'Connessione non disponibile. Riprova.' } }
  }

  async function signOut() {
    await supabase.auth.signOut({ scope: 'local' })
    setMembership(null)
    setSession(null)
  }

  async function requestPasswordReset(email: string) {
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: window.location.origin + '/reset-password',
      })
      return !error
    } catch { return false }
  }

  async function updatePassword(password: string) {
    try {
      const { error } = await supabase.auth.updateUser({ password })
      return !error
    } catch { return false }
  }

  const current = membership?.userId === userId ? membership : null
  return <AuthContext.Provider value={{
    session, loading, role: current?.role ?? null,
    roleLoading: Boolean(userId && !current), roleError: current?.error ?? false,
    passwordGate: current?.gate ?? 'blocked',
    signIn, signOut, requestPasswordReset, updatePassword,
  }}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth deve essere usato dentro AuthProvider')
  return ctx
}
