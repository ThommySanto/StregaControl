import { useEffect, useState, type FormEvent } from 'react'
import { supabase } from '@/db/supabaseClient'
import { useAuth } from '@/auth/AuthContext'
import { useMemberNames } from '@/auth/useMemberNames'

interface Comment { id: string; author_id: string; body: string; created_at: string }
export function ElementComments({ id }: { id: string }) {
  const { role, session } = useAuth()
  const names = useMemberNames()
  const [comments,setComments] = useState<Comment[]>([])
  const [body,setBody] = useState('')
  const [error,setError] = useState('')
  const [revision,setRevision] = useState(0)
  useEffect(() => {
    let cancelled = false
    async function load() {
      const { data,error: err } = await supabase.from('element_comments').select('*').eq('element_id',id).order('created_at')
      if (!cancelled) { setComments((data ?? []) as Comment[]); if (err) setError('Commenti non disponibili.') }
    }
    void load()
    const timer = setInterval(() => { if (document.visibilityState === 'visible') void load() }, 30000)
    return () => { cancelled = true; clearInterval(timer) }
  }, [id,revision])
  async function add(e: FormEvent) {
    e.preventDefault()
    if (!body.trim() || !session) return
    const { error: err } = await supabase.from('element_comments').insert({element_id:id,body:body.trim()})
    if (err) { setError('Commento non salvato.'); return }
    setBody(''); setError(''); setRevision(n => n+1)
  }
  async function remove(comment: Comment) {
    if (!window.confirm('Eliminare il commento?')) return
    const { error: err } = await supabase.from('element_comments').delete().eq('id',comment.id)
    if (err) setError('Eliminazione non riuscita.')
    else setRevision(n => n+1)
  }
  return <section className="mt-4 border-t pt-3"><h3 className="text-sm font-semibold">Commenti</h3>
    {comments.map(c => <div key={c.id} className="my-2 rounded bg-gray-100 p-2 text-sm text-gray-900">
      <small>{names[c.author_id] ?? 'Membro senza nickname'} · {new Date(c.created_at).toLocaleString('it-IT')}</small><p className="break-words">{c.body}</p>
      {(role === 'admin' || role === 'organizer' || (role === 'collaborator' && c.author_id === session?.user.id)) &&
        <button className="underline" onClick={() => remove(c)}>Elimina</button>}
    </div>)}
    {role !== 'viewer' && <form onSubmit={add}><textarea aria-label="Commento" required maxLength={2000}
      value={body} onChange={e => setBody(e.target.value)} className="w-full rounded border p-2" />
      <button className="rounded border px-3 py-1 text-sm">Invia</button></form>}
    {error && <p role="alert" className="text-red-700">{error}</p>}
  </section>
}
