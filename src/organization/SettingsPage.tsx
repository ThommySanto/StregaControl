import { useEffect, useState, type FormEvent } from 'react'
import { useAuth } from '@/auth/AuthContext'
import { supabase } from '@/db/supabaseClient'

export default function SettingsPage() {
  const { session, role, signOut, requestPasswordReset } = useAuth()
  const [message,setMessage] = useState('')
  const [nickname,setNickname] = useState('')
  const [profileMessage,setProfileMessage] = useState('')
  const [saving,setSaving] = useState(false)
  useEffect(() => {
    let active = true
    void supabase.rpc('my_nickname').then(({ data, error }) => {
      if (active && !error) setNickname(data ?? '')
    })
    return () => { active = false }
  }, [])
  async function saveNickname(event: FormEvent) {
    event.preventDefault()
    setSaving(true); setProfileMessage('')
    try {
      const { error } = await supabase.rpc('set_my_nickname', { p_nickname: nickname.trim() })
      if (error) {
        setProfileMessage(error.code === '23505' ? 'Nickname già utilizzato. Scegline un altro.' : 'Nickname non valido o salvataggio non riuscito.')
        return
      }
      setNickname(nickname.trim()); setProfileMessage('Nickname salvato.')
      window.dispatchEvent(new Event('strega:nickname-updated'))
    } catch { setProfileMessage('Connessione non disponibile.') }
    finally { setSaving(false) }
  }
  async function reset() {
    if (!session?.user.email) return
    const ok = await requestPasswordReset(session.user.email)
    setMessage(ok ? 'Richiesto il collegamento per il recupero password.' : 'Richiesta non riuscita.')
  }
  return <main className="page-content"><div className="page-heading"><h1>Impostazioni</h1></div>
    <form className="surface form-stack" onSubmit={saveNickname}>
      <h2 className="section-title">Profilo pubblico</h2>
      <label>Nickname<input value={nickname} onChange={e => setNickname(e.target.value)}
        required minLength={2} maxLength={32} placeholder="Come vuoi essere chiamato?" /></label>
      <p className="muted">Visibile agli altri membri. L'email resta il metodo di accesso.</p>
      <button className="primary-link" disabled={saving}>Salva nickname</button>
      {profileMessage && <p role="status">{profileMessage}</p>}
    </form>
    <section className="surface form-stack"><h2 className="section-title">Account</h2>
      <p>{session?.user.email}</p><p className="muted">Ruolo · {role}</p>
      <div className="flex flex-wrap gap-3"><button className="primary-link" onClick={reset}>Reimposta password</button>
        <button className="quiet-button" onClick={signOut}>Esci da questo dispositivo</button></div>
      {message && <p role="status">{message}</p>}
    </section>
  </main>
}
