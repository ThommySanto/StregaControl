import { useEffect, useState } from 'react'
import { useAuth } from '@/auth/AuthContext'
import { useEdition } from '@/editions/EditionContext'
import { supabase } from '@/db/supabaseClient'

interface Entry { id: string; action: string; resource_type: string | null; resource_id: string | null;
  user_id: string | null; element_name: string | null; created_at: string; before_data: unknown; after_data: unknown }
export default function HistoryPage() {
  const { role } = useAuth()
  const { edition } = useEdition()
  const [entries,setEntries] = useState<Entry[]>([])
  const [loading,setLoading] = useState(true)
  const [error,setError] = useState(false)
  useEffect(() => {
    let cancelled = false
    setEntries([]); setLoading(Boolean(edition))
    if (edition && (role === 'admin' || role === 'organizer')) void supabase.from('change_log').select('*')
      .eq('edition_id',edition.id).order('created_at',{ascending:false}).limit(200)
      .then(({data,error:err}) => { if (!cancelled) { setEntries((data ?? []) as Entry[]); setError(Boolean(err)); setLoading(false) } })
    return () => { cancelled = true }
  }, [edition,role])
  if (role !== 'admin' && role !== 'organizer') return <main className="page-content">Accesso non autorizzato.</main>
  return <main className="page-content"><div className="page-heading"><h1>Storico</h1></div>
    {error ? <p role="alert">Storico non disponibile.</p> : loading ? <p>Caricamento…</p> :
      entries.length ? entries.map(e => <article key={e.id} className="surface">
        <h2 className="section-title">{e.action} · {e.element_name ?? e.resource_type}</h2>
        <p className="muted">{new Date(e.created_at).toLocaleString('it-IT')} · {e.user_id ?? 'Sistema'}</p>
        <details><summary>Dettagli modifica</summary><pre className="overflow-auto text-xs">{JSON.stringify({
          prima: e.before_data, dopo: e.after_data
        },null,2)}</pre></details>
      </article>) : <p>Nessuna modifica registrata.</p>}
  </main>
}
