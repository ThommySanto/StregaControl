import { useState, type FormEvent } from 'react'
import { Navigate } from 'react-router-dom'
import { useAuth } from './AuthContext'

export default function RequiredPasswordPage() {
  const { session, loading, roleLoading, passwordGate, signOut } = useAuth()
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!session || busy) return
    if (password.length < 12 || password.length > 128 || password !== confirmation) {
      setMessage('Usa da 12 a 128 caratteri e verifica che le password coincidano.'); return
    }
    setBusy(true); setMessage('')
    try {
      const response = await fetch('/api/password-reset', {
        method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + session.access_token },
        body: JSON.stringify({ action: 'complete', password }),
      })
      if (!response.ok) { setMessage('Cambio non riuscito. Contatta un amministratore se il problema persiste.'); return }
      setPassword(''); setConfirmation('')
      await signOut()
    } catch { setMessage('Connessione non disponibile. Riprova.') }
    finally { setBusy(false) }
  }
  if (loading || (session && roleLoading)) return <p role="status">Verifica della sessione.</p>
  if (!session) return <Navigate to="/login" replace />
  if (passwordGate !== 'change') return <Navigate to="/" replace />
  return <main className="login-screen"><form className="login-card" onSubmit={submit}>
    <h1>Imposta una nuova password</h1>
    <p>Per continuare devi sostituire la password temporanea.</p>
    <label>Nuova password<input type="password" autoComplete="new-password" minLength={12} maxLength={128}
      required value={password} onChange={e => setPassword(e.target.value)} /></label>
    <label>Conferma password<input type="password" autoComplete="new-password" required
      value={confirmation} onChange={e => setConfirmation(e.target.value)} /></label>
    {message && <p role="alert">{message}</p>}
    <button className="primary-link" disabled={busy}>{busy ? 'Salvataggio...' : 'Cambia password'}</button>
    <button type="button" className="quiet-button" disabled={busy} onClick={signOut}>Esci</button>
  </form></main>
}
