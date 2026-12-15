import { useEffect, useState, type FormEvent } from 'react'
import { useEdition } from '@/editions/EditionContext'
import { useAuth } from '@/auth/AuthContext'
import { useMemberNames } from '@/auth/useMemberNames'
import { supabase } from '@/db/supabaseClient'
import type { Zone } from '@/types'

interface Task { id: string; title: string; notes: string | null; zone_id: string | null; assigned_to: string | null;
  due_date: string | null; completed: boolean; updated_at: string }
export default function TasksPage() {
  const { edition } = useEdition()
  const { role, session } = useAuth()
  const names = useMemberNames()
  const manage = role === 'admin' || role === 'organizer'
  const [tasks,setTasks] = useState<Task[]>([])
  const [zones,setZones] = useState<Zone[]>([])
  const [members,setMembers] = useState<{user_id:string; email:string}[]>([])
  const [editing,setEditing] = useState<Task | null>(null)
  const [title,setTitle] = useState('')
  const [notes,setNotes] = useState('')
  const [zone,setZone] = useState('')
  const [assignee,setAssignee] = useState('')
  const [due,setDue] = useState('')
  const [mine,setMine] = useState(false)
  const [message,setMessage] = useState('')
  const [loading,setLoading] = useState(true)
  const [revision,setRevision] = useState(0)
  useEffect(() => {
    let cancelled = false
    setTasks([]); setZones([]); setLoading(Boolean(edition))
    setEditing(null); setTitle(''); setNotes(''); setZone(''); setAssignee(''); setDue('')
    if (edition) void Promise.all([
      supabase.from('tasks').select('*').eq('edition_id',edition.id).order('due_date'),
      supabase.from('zones').select('*').eq('edition_id',edition.id),
      manage ? supabase.rpc('organizational_members') : Promise.resolve({ data: [], error: null }),
    ]).then(([t,z,m]) => {
      if (cancelled) return
      if (t.error || z.error || m.error) setMessage('Impossibile caricare tutte le attività.')
      setTasks((t.data ?? []) as Task[]); setZones((z.data ?? []) as Zone[]); setMembers(m.data ?? []); setLoading(false)
    })
    return () => { cancelled = true }
  }, [edition, manage, revision])
  async function add(e: FormEvent) {
    e.preventDefault()
    if (!edition) return
    const patch = { title: title.trim(), notes: notes.trim() || null, zone_id: zone || null,
      assigned_to: assignee || null, due_date: due || null }
    const result = editing
      ? await supabase.from('tasks').update(patch).eq('id',editing.id).eq('updated_at',editing.updated_at).select('id').maybeSingle()
      : await supabase.from('tasks').insert({ ...patch, edition_id: edition.id }).select('id').single()
    if (result.error || !result.data) { setMessage('Salvataggio non riuscito. Verifica eventuali conflitti.'); return }
    setEditing(null)
    setTitle(''); setNotes(''); setZone(''); setAssignee(''); setDue(''); setRevision(n => n+1)
  }
  function edit(t: Task) {
    setEditing(t); setTitle(t.title); setNotes(t.notes ?? ''); setZone(t.zone_id ?? '')
    setAssignee(t.assigned_to ?? ''); setDue(t.due_date ?? '')
  }
  function cancelEdit() {
    setEditing(null); setTitle(''); setNotes(''); setZone(''); setAssignee(''); setDue('')
  }
  async function toggle(t: Task) {
    const { data,error } = await supabase.from('tasks').update({completed: !t.completed})
      .eq('id',t.id).eq('updated_at',t.updated_at).select('id').maybeSingle()
    if (error || !data) setMessage('Modifica non riuscita. Ricarica per verificare i conflitti.')
    else { setMessage('Attività aggiornata.'); setRevision(n => n+1) }
  }
  async function remove(t: Task) {
    if (!window.confirm('Eliminare questa attività?')) return
    const { data,error } = await supabase.from('tasks').delete().eq('id',t.id).eq('updated_at',t.updated_at).select('id').maybeSingle()
    if (error || !data) setMessage('Eliminazione non riuscita.')
    else setRevision(n => n+1)
  }
  const visible = tasks.filter(t => !mine || t.assigned_to === session?.user.id)
  return <main className="page-content"><div className="page-heading"><h1>Checklist</h1>
    <label className="inline-check"><input type="checkbox" checked={mine} onChange={e => setMine(e.target.checked)} />Assegnate a me</label></div>
    {message && <p role="status">{message}</p>}
    {manage && edition && <form className="surface form-stack" onSubmit={add}>
      <h2 className="section-title">{editing ? 'Modifica attività' : 'Nuova attività'}</h2>
      <label>Titolo<input required maxLength={200} value={title} onChange={e => setTitle(e.target.value)} /></label>
      <label>Zona<select value={zone} onChange={e => setZone(e.target.value)}><option value="">Nessuna</option>
        {zones.map(z => <option key={z.id} value={z.id}>{z.name}</option>)}</select></label>
      <label>Responsabile<select value={assignee} onChange={e => setAssignee(e.target.value)}><option value="">Nessuno</option>
        {members.map(m => <option key={m.user_id} value={m.user_id}>{names[m.user_id] ?? 'Membro senza nickname'}</option>)}</select></label>
      <label>Scadenza<input type="date" value={due} onChange={e => setDue(e.target.value)} /></label>
      <label>Note<textarea maxLength={5000} value={notes} onChange={e => setNotes(e.target.value)} /></label>
      <div className="flex gap-3"><button className="primary-link">{editing ? 'Salva attività' : 'Aggiungi attività'}</button>
        {editing && <button type="button" className="quiet-button" onClick={cancelEdit}>Annulla</button>}</div>
    </form>}
    {loading ? <p>Caricamento…</p> : visible.length ? visible.map(t => <article key={t.id} className="surface">
      <label className="inline-check"><input type="checkbox" checked={t.completed}
        disabled={!manage && !(role === 'collaborator' && t.assigned_to === session?.user.id)} onChange={() => toggle(t)} />
        <strong>{t.title}</strong></label>
      <p className="muted">{zones.find(z => z.id === t.zone_id)?.name ?? 'Senza zona'} · {t.due_date ?? 'Senza scadenza'}</p>
      {t.notes && <p>{t.notes}</p>}{manage && <div className="flex gap-4">
        <button className="quiet-button" onClick={() => edit(t)}>Modifica</button>
        <button className="quiet-button" onClick={() => remove(t)}>Elimina</button></div>}
    </article>) : <p>Nessuna attività.</p>}
  </main>
}
