import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from './AuthContext'

export default function ResetPasswordPage() {
  const { session, loading, updatePassword, signOut } = useAuth()
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [message, setMessage] = useState('')
  const [done, setDone] = useState(false)
  const [busy, setBusy] = useState(false)

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (password.length < 8 || password !== confirmation) {
      setMessage('Usa almeno 8 caratteri e verifica che le password coincidano.')
      return
    }
    setBusy(true)
    const ok = await updatePassword(password)
    setBusy(false)
    if (!ok) { setMessage('Impossibile aggiornare la password. Richiedi un nuovo collegamento.'); return }
    setPassword('')
    setConfirmation('')
    setMessage('Password aggiornata. Accedi nuovamente.')
    setDone(true)
    await signOut()
  }

  return <main className="mx-auto max-w-sm p-6">
    <h1 className="text-xl font-semibold">Reimposta password</h1>
    {loading && <p role="status">Verifica della sessione…</p>}
    {!loading && !session && !done && <p className="my-4">Collegamento non valido o scaduto. Richiedine uno nuovo dalla pagina di accesso.</p>}
    {session && !done && <form onSubmit={submit} className="my-4 space-y-3">
      <label className="block">Nuova password
        <input type="password" autoComplete="new-password" required minLength={8} value={password}
          onChange={e => setPassword(e.target.value)} className="block w-full rounded border p-2" />
      </label>
      <label className="block">Conferma password
        <input type="password" autoComplete="new-password" required value={confirmation}
          onChange={e => setConfirmation(e.target.value)} className="block w-full rounded border p-2" />
      </label>
      <button disabled={busy} className="rounded bg-violet-700 px-4 py-2 text-white">Aggiorna password</button>
    </form>}
    {message && <p role="status" className="my-3">{message}</p>}
    <Link to="/login" className="underline">Torna all’accesso</Link>
  </main>
}
