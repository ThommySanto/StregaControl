import { useState, type FormEvent } from 'react'
import { useAuth } from './AuthContext'
import { BrandMark } from '@/ui/BrandMark'

export default function LoginPage() {
  const { signIn, requestPasswordReset } = useAuth()
  const [email,setEmail] = useState('')
  const [password,setPassword] = useState('')
  const [reset,setReset] = useState(false)
  const [message,setMessage] = useState('')
  const [busy,setBusy] = useState(false)
  async function submit(e: FormEvent) {
    e.preventDefault(); setBusy(true); setMessage('')
    if (reset) {
      const ok = await requestPasswordReset(email.trim())
      setMessage(ok ? 'Se l’indirizzo è registrato riceverai un collegamento per la password.' : 'Richiesta non riuscita. Riprova.')
    } else {
      const { error } = await signIn(email.trim(),password)
      if (error) setMessage(error)
    }
    setBusy(false)
  }
  return <main className="login-screen">
    <form onSubmit={submit} className="login-card">
      <div className="login-brand"><BrandMark /><strong>StregaControl</strong></div>
      <p className="eyebrow">Notte delle Streghe · Polverigi</p>
      <h1>{reset ? 'Recupera password' : 'Accesso organizzazione'}</h1>
      <p className="muted">{reset ? 'Inserisci l’email del tuo account.' : 'Accedi allo spazio riservato.'}</p>
      <label>Email<input type="email" autoComplete="email" required value={email} onChange={e => setEmail(e.target.value)} /></label>
      {!reset && <label>Password<input type="password" autoComplete="current-password" required value={password}
        onChange={e => setPassword(e.target.value)} /></label>}
      {message && <p role="status">{message}</p>}
      <button disabled={busy} className="primary-link">{busy ? 'Attendi…' : reset ? 'Invia collegamento' : 'Accedi'}</button>
      <button type="button" className="quiet-button" onClick={() => { setReset(!reset); setMessage(''); setPassword('') }}>
        {reset ? 'Torna al login' : 'Password dimenticata?'}</button>
    </form>
  </main>
}
