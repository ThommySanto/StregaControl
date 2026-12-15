import { useEffect, useState } from 'react'
import { useEdition } from '@/editions/EditionContext'
import { useAuth } from '@/auth/AuthContext'
import { supabase } from '@/db/supabaseClient'

interface SnapshotRow { id: string; name: string; category: string; type: string; zone_id: string | null;
  x: number; y: number; quantity: number | null; status: string }
export function BaselinePanel() {
  const { edition } = useEdition()
  const { role } = useAuth()
  const allowed = role === 'admin' || role === 'organizer'
  const [baseline,setBaseline] = useState<SnapshotRow[] | null>(null)
  const [message,setMessage] = useState('')
  const [revision,setRevision] = useState(0)
  useEffect(() => {
    let cancelled = false
    setBaseline(null); setMessage('')
    if (edition && allowed) void supabase.from('edition_baselines').select('elements')
      .eq('edition_id',edition.id).maybeSingle().then(({data,error}) => {
        if (cancelled) return
        if (error) setMessage('Piano iniziale non disponibile.')
        else if (data) setBaseline(data.elements as SnapshotRow[])
      })
    return () => { cancelled = true }
  }, [edition, allowed, revision])
  if (!allowed || !edition) return null
  async function capture() {
    if (!edition || !window.confirm('Salvare il piano iniziale di questa edizione?')) return
    const { error } = await supabase.rpc('capture_baseline',{p_edition:edition.id})
    if (error) setMessage('Impossibile salvare il piano iniziale.')
    else setRevision(n => n+1)
  }
  async function compare() {
    if (!edition || !baseline) return
    const { data,error } = await supabase.from('elements')
      .select('id,name,category,type,zone_id,x,y,quantity,status').eq('edition_id',edition.id)
    if (error) { setMessage('Confronto non disponibile.'); return }
    const current = (data ?? []) as SnapshotRow[]
    const fingerprint = (r: SnapshotRow) => JSON.stringify([
      r.name,r.category,r.type,r.zone_id,r.x,r.y,r.quantity,r.status,
    ])
    const before = new Map(baseline.map(r => [r.id,fingerprint(r)]))
    const added = current.filter(r => !before.has(r.id)).length
    const currentIds = new Set(current.map(r => r.id))
    const removed = baseline.filter(r => !currentIds.has(r.id)).length
    const changed = current.filter(r => before.has(r.id) && before.get(r.id) !== fingerprint(r)).length
    setMessage('Aggiunti ' + added + ' · Rimossi ' + removed + ' · Modificati ' + changed)
  }
  return <section className="surface form-stack"><h2 className="section-title">Piano iniziale e finale</h2>
    <p className="muted">Il piano iniziale conserva posizione, categoria, quantità e stato degli elementi.</p>
    <button className="primary-link" onClick={baseline ? compare : capture}>
      {baseline ? 'Confronta con il piano attuale' : 'Salva piano iniziale'}</button>
    {message && <p role="status">{message}</p>}
  </section>
}
