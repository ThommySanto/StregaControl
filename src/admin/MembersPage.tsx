import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { useAuth, type MemberRole } from '@/auth/AuthContext'
import { supabase } from '@/db/supabaseClient'
import { useMemberNames } from '@/auth/useMemberNames'
import { ACTION_LABELS } from '@/organization/historyLabels'

const roles: MemberRole[] = ['viewer', 'collaborator', 'organizer', 'admin']
interface Member { user_id: string; email: string; role: MemberRole; status: 'active' | 'pending' | 'awaiting_activation' }
interface Audit { actor_id: string; target_id: string; action: string; old_role: string | null; new_role: string | null; created_at: string }

function RoleSelect({ value, onChange }: { value: MemberRole; onChange: (role: MemberRole) => void }) {
  return <select aria-label="Ruolo" className="rounded border p-2" value={value}
    onChange={e => onChange(e.target.value as MemberRole)}>
    {roles.map(r => <option key={r} value={r}>{r}</option>)}
  </select>
}

function MemberRow({ member, nickname, busy, onChange, onReset, self }: {
  nickname?: string
  member: Member; busy: boolean; onChange: (id: string, role: MemberRole | null) => void
  onReset: (id: string) => void; self: boolean
}) {
  const [role, setRole] = useState(member.role)
  return <li className="flex flex-wrap items-center gap-3 border-b py-3">
    <div className="min-w-0 flex-1">
      <p className="break-all font-medium">{nickname ?? 'Membro senza nickname'}</p>
      <details className="text-sm"><summary>Identità account</summary>{member.email}</details>
      <p className="text-sm">{member.status === 'active' ? 'Attivo' :
        member.status === 'pending' ? 'Invito in attesa' : 'Da attivare'}</p>
    </div>
    {member.status === 'active' && <RoleSelect value={role} onChange={setRole} />}
    {member.status === 'active' && role !== member.role &&
      <button disabled={busy} className="rounded border px-3 py-2" onClick={() => {
        if (window.confirm('Confermi la modifica dei permessi?')) onChange(member.user_id, role)
      }}>Salva ruolo</button>}
    {member.status === 'active' && !self && <button disabled={busy} className="quiet-button" onClick={() => {
      if (window.confirm('Ripristinare la password? Le sessioni esistenti perderanno accesso a StregaControl.')) onReset(member.user_id)
    }}>Ripristina password</button>}
    {member.status === 'awaiting_activation' &&
      <button disabled={busy} className="rounded border px-3 py-2" onClick={() => {
        if (window.confirm('Confermi l’attivazione dell’accesso?')) onChange(member.user_id, member.role)
      }}>Attiva</button>}
    <button disabled={busy} className="rounded border border-red-500 px-3 py-2" onClick={() => {
      if (window.confirm('Confermi la revoca dell’accesso o dell’invito?')) onChange(member.user_id, null)
    }}>Revoca</button>
  </li>
}

export default function MembersPage() {
  const { role, session } = useAuth()
  const names = useMemberNames()
  const [members, setMembers] = useState<Member[]>([])
  const [history, setHistory] = useState<Audit[]>([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [email, setEmail] = useState('')
  const [newRole, setNewRole] = useState<MemberRole>('viewer')
  const [mode, setMode] = useState<'existing' | 'invite'>('existing')
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('all')
  const [temporary, setTemporary] = useState<{ password: string; member: string } | null>(null)

  async function resetPassword(id: string) {
    if (!session) return
    setBusy(true); setMessage(''); setTemporary(null)
    try {
      const response = await fetch('/api/password-reset', {
        method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + session.access_token },
        body: JSON.stringify({ action: 'request', target: id }),
      })
      const result = await response.json()
      if (!response.ok || typeof result.temporary !== 'string') {
        setMessage(result.error || 'Ripristino non riuscito.'); return
      }
      setTemporary({ password: result.temporary, member: names[id] ?? 'Membro selezionato' })
    } catch { setMessage('Ripristino non riuscito. Verifica prima di riprovare.') }
    finally { setBusy(false) }
  }

  const load = useCallback(async () => {
    const [list, log] = await Promise.all([
      supabase.rpc('admin_list_members'), supabase.rpc('admin_member_history'),
    ])
    if (list.error || log.error) setMessage('Impossibile caricare membri o storico.')
    else { setMembers((list.data ?? []) as Member[]); setHistory((log.data ?? []) as Audit[]) }
    setLoading(false)
  }, [])

  useEffect(() => { if (role === 'admin') void load() }, [role, load])

  async function add(event: FormEvent) {
    event.preventDefault()
    if (!session || !window.confirm('Confermi l’assegnazione del ruolo selezionato?')) return
    setBusy(true); setMessage('')
    try {
      if (mode === 'existing') {
        const { error } = await supabase.rpc('admin_add_existing', { member_email: email.trim(), new_role: newRole })
        if (error) throw new Error('Account non trovato, non confermato o già membro.')
      } else {
        const res = await fetch('/api/invite', {
          method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + session.access_token },
          body: JSON.stringify({ email: email.trim(), role: newRole }),
        })
        const result = await res.json()
        if (!res.ok) throw new Error(result.error || 'Invito non riuscito.')
      }
      setEmail(''); setMessage(mode === 'invite' ? 'Invito inviato. Attiva l’accesso dopo la conferma.' : 'Membro aggiunto.')
      await load()
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Operazione non riuscita.') }
    finally { setBusy(false) }
  }

  async function change(id: string, next: MemberRole | null) {
    setBusy(true); setMessage('')
    try {
      const { error } = await supabase.rpc('admin_change_member', { target: id, new_role: next })
      if (error) { setMessage('Operazione rifiutata. Verifica i permessi e la presenza di un altro amministratore.'); return }
      setMessage('Permessi aggiornati.')
      await load()
    } catch { setMessage('Operazione non riuscita.') }
    finally { setBusy(false) }
  }

  if (role !== 'admin') return <main className="p-6">Accesso non autorizzato.</main>
  const visible = members.filter(m => (m.email.toLowerCase().includes(query.toLowerCase()) ||
    (names[m.user_id] ?? '').toLowerCase().includes(query.toLowerCase())) && (filter === 'all' || m.role === filter))
  return <main className="page-content">
    <Link to="/" className="underline">Dashboard</Link>
    <h1 className="text-2xl font-semibold">Utenti e permessi</h1>
    <form onSubmit={add} className="surface form-stack">
      <select aria-label="Tipo di operazione" value={mode} onChange={e => setMode(e.target.value as 'existing' | 'invite')} className="rounded border p-2">
        <option value="existing">Aggiungi account esistente</option><option value="invite">Invita via email</option>
      </select>
      <input type="email" required maxLength={254} aria-label="Email membro" placeholder="Email"
        value={email} onChange={e => setEmail(e.target.value)} className="min-w-0 flex-1 rounded border p-2" />
      <RoleSelect value={newRole} onChange={setNewRole} />
      <button disabled={busy} className="rounded bg-violet-700 px-4 py-2 text-white">Conferma</button>
    </form>
    {message && <p role="status">{message}</p>}
    <div className="flex flex-wrap gap-2">
      <input aria-label="Cerca membri" placeholder="Cerca nickname o email" value={query} onChange={e => setQuery(e.target.value)} className="rounded border p-2" />
      <select aria-label="Filtra per ruolo" value={filter} onChange={e => setFilter(e.target.value)} className="rounded border p-2">
        <option value="all">Tutti i ruoli</option>{roles.map(r => <option key={r}>{r}</option>)}
      </select>
    </div>
    {loading ? <p>Caricamento…</p> : visible.length === 0 ? <p>Nessun membro trovato.</p> :
      <ul>{visible.map(m => <MemberRow key={m.user_id + ':' + m.role} member={m} nickname={names[m.user_id]}
        busy={busy} onChange={change} onReset={resetPassword} self={m.user_id === session?.user.id} />)}</ul>}
    {temporary && <section className="surface form-stack" role="status">
      <h2 className="section-title">Password temporanea per {temporary.member}</h2>
      <p>Comunicala al destinatario tramite un canale privato. È valida per 24 ore e sarà richiesta una nuova password al primo accesso.</p>
      <output className="break-all font-mono">{temporary.password}</output>
      <button className="quiet-button" onClick={() => setTemporary(null)}>Ho comunicato la password</button>
    </section>}
    <h2 className="text-lg font-semibold">Storico amministrativo</h2>
    <ul className="space-y-2 text-sm">{history.map((h, i) => <li key={i} className="rounded border p-2">
      {new Date(h.created_at).toLocaleString('it-IT')} · {ACTION_LABELS[h.action] ?? 'Operazione'} · {h.old_role ?? '-'} → {h.new_role ?? '-'}
      <div>Autore {names[h.actor_id] ?? 'Membro senza nickname'} · Destinatario {names[h.target_id] ?? 'Membro senza nickname'}</div>
    </li>)}</ul>
  </main>
}
