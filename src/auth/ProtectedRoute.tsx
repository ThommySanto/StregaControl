import type { ReactNode } from 'react'
import { Navigate } from 'react-router-dom'
import { useAuth } from './AuthContext'

export default function ProtectedRoute({ children }: { children: ReactNode }) {
  const { session, loading, role, roleLoading, roleError, signOut, passwordGate } = useAuth()
  if (loading || (session && roleLoading)) {
    return <div role="status" className="p-6 text-center">Verifica dell’accesso in corso.</div>
  }
  if (!session) return <Navigate to="/login" replace />
  if (!roleError && passwordGate === 'change') return <Navigate to="/cambio-password" replace />
  if (!roleError && passwordGate === 'blocked') return <main className="page-content">
    <h1>Sessione non più valida</h1>
    <p>Accedi nuovamente con la password temporanea o contatta un amministratore.</p>
    <button className="primary-link" onClick={signOut}>Esci</button>
  </main>
  if (roleError || !role) {
    return (
      <main className="mx-auto max-w-md p-6">
        <h1 className="text-xl font-semibold">{roleError ? 'Verifica non disponibile' : 'Accesso non autorizzato'}</h1>
        <p className="my-4">{roleError
          ? 'Impossibile verificare i permessi. Ricarica la pagina o riprova più tardi.'
          : 'Il tuo account non è ancora autorizzato. Contatta un amministratore dell’organizzazione.'}</p>
        <button className="rounded border px-4 py-2" onClick={signOut}>Esci</button>
      </main>
    )
  }
  return <>{children}</>
}
