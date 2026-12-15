import { useState } from 'react'
import { useAuth } from '@/auth/AuthContext'

export default function SettingsPage() {
  const { session, role, signOut, requestPasswordReset } = useAuth()
  const [message,setMessage] = useState('')
  async function reset() {
    if (!session?.user.email) return
    const ok = await requestPasswordReset(session.user.email)
    setMessage(ok ? 'Richiesto il collegamento per il recupero password.' : 'Richiesta non riuscita.')
  }
  return <main className="page-content"><div className="page-heading"><h1>Impostazioni</h1></div>
    <section className="surface form-stack"><h2 className="section-title">Account</h2>
      <p>{session?.user.email}</p><p className="muted">Ruolo · {role}</p>
      <div className="flex flex-wrap gap-3"><button className="primary-link" onClick={reset}>Reimposta password</button>
        <button className="quiet-button" onClick={signOut}>Esci da questo dispositivo</button></div>
      {message && <p role="status">{message}</p>}
    </section>
  </main>
}
