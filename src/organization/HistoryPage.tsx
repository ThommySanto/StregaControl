import { useEffect, useState } from 'react'
import { useAuth } from '@/auth/AuthContext'
import { useMemberNames } from '@/auth/useMemberNames'
import { useEdition } from '@/editions/EditionContext'
import { supabase } from '@/db/supabaseClient'
import type { Zone } from '@/types'
import { ACTION_LABELS, RESOURCE_LABELS, describeChanges } from './historyLabels'

interface Entry {
  id: string; action: string; resource_type: string | null; user_id: string | null
  element_name: string | null; created_at: string
  before_data: Record<string, unknown> | null; after_data: Record<string, unknown> | null
}
export default function HistoryPage() {
  const { role } = useAuth()
  const { edition } = useEdition()
  const names = useMemberNames()
  const [entries,setEntries] = useState<Entry[]>([])
  const [zones,setZones] = useState<Zone[]>([])
  const [loading,setLoading] = useState(true)
  const [error,setError] = useState(false)
  useEffect(() => {
    let cancelled = false
    setEntries([]); setZones([]); setLoading(Boolean(edition)); setError(false)
    if (edition && (role === 'admin' || role === 'organizer')) void Promise.all([
      supabase.from('change_log').select('*').eq('edition_id',edition.id).order('created_at',{ascending:false}).limit(200),
      supabase.from('zones').select('*').eq('edition_id',edition.id),
    ]).then(([log,z]) => {
      if (!cancelled) { setEntries((log.data ?? []) as Entry[]); setZones((z.data ?? []) as Zone[])
        setError(Boolean(log.error || z.error)); setLoading(false) }
    }).catch(() => { if (!cancelled) { setError(true); setLoading(false) } })
    return () => { cancelled = true }
  }, [edition,role])
  if (role !== 'admin' && role !== 'organizer') return <main className="page-content">Accesso non autorizzato.</main>
  return <main className="page-content"><div className="page-heading"><h1>Storico</h1></div>
    {error ? <p role="alert">Storico non disponibile.</p> : loading ? <p>Caricamento...</p> :
      entries.length ? entries.map(e => {
        const changes = describeChanges(e.before_data, e.after_data, zones, names)
        return <article key={e.id} className="surface history-entry">
          <h2 className="section-title">{ACTION_LABELS[e.action] ?? 'Operazione'} · {e.element_name ?? RESOURCE_LABELS[e.resource_type ?? ''] ?? 'Risorsa'}</h2>
          <p className="muted">{new Date(e.created_at).toLocaleString('it-IT')} · {e.user_id ? names[e.user_id] ?? 'Membro senza nickname' : 'Sistema'}</p>
          {changes.length > 0 && <details><summary>Dettagli della modifica</summary>
            <ul>{changes.map((change,i) => <li key={i}>{change}</li>)}</ul></details>}
        </article>
      }) : <p>Nessuna modifica registrata.</p>}
  </main>
}
