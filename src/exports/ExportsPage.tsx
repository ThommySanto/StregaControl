import { useEffect, useMemo, useState } from 'react'
import { useAuth } from '@/auth/AuthContext'
import { useEdition } from '@/editions/EditionContext'
import { useElements } from '@/elements/useElements'
import { CATEGORY_DEFS } from '@/elements/catalog'
import { supabase } from '@/db/supabaseClient'
import { parseBaseMapSvg, type ParsedBaseMap } from '@/map/parseSvg'
import { downloadCsv } from '@/inventory/downloadCsv'
import type { Zone, Poi } from '@/types'

export default function ExportsPage() {
  const { role } = useAuth()
  const { edition } = useEdition()
  const allowed = role === 'admin' || role === 'organizer'
  const { elements, loading, loadError } = useElements(allowed ? edition?.id ?? null : null)
  const [poi,setPoi] = useState<Poi[]>([])
  const [zones,setZones] = useState<Zone[]>([])
  const [svg,setSvg] = useState('')
  const [zone,setZone] = useState('')
  const [category,setCategory] = useState('')
  const [error,setError] = useState(false)
  useEffect(() => {
    let cancelled = false
    setSvg(''); setZones([]); setPoi([]); setZone(''); setCategory('')
    if (edition && allowed) void Promise.all([
      supabase.from('base_maps').select('svg_data').eq('id',edition.base_map_id).single(),
      supabase.from('zones').select('*').eq('edition_id',edition.id),
      supabase.from('poi').select('*').eq('edition_id',edition.id),
    ]).then(([m,z,p]) => {
      if (!cancelled) { setSvg(m.data?.svg_data ?? ''); setZones((z.data ?? []) as Zone[]); setPoi((p.data ?? []) as Poi[]); setError(Boolean(m.error || z.error || p.error)) }
    })
    return () => { cancelled = true }
  }, [edition, allowed])
  const parsed: ParsedBaseMap = useMemo(() => parseBaseMapSvg(svg), [svg])
  const rows = elements.filter(e => (!zone || e.zone_id === zone) && (!category || e.category === category))
  const zoneLabel = zones.find(z => z.id === zone)?.name ?? 'Tutte le zone'
  const categoryLabel = CATEGORY_DEFS.find(c => c.value === category)?.label ?? 'Tutte le categorie'
  const nameOfZone = (id: string | null) => zones.find(z => z.id === id)?.name ?? 'Senza zona'
  if (!allowed) return <main className="page-content">Accesso non autorizzato.</main>
  function csv() {
    downloadCsv('inventario-' + edition?.year + '.csv', [
      ['Nome','Categoria','Zona','Quantità','Stato'], ...rows.map(e => [e.name,e.category,nameOfZone(e.zone_id),e.quantity,e.status]),
    ])
  }
  return <main className="page-content"><div className="page-heading"><h1>Esportazioni</h1></div>
    <section className="surface form-stack">
      <h2 className="section-title">Seleziona il contenuto</h2>
      <label>Zona<select value={zone} onChange={e => setZone(e.target.value)}><option value="">Tutte</option>
        {zones.map(z => <option key={z.id} value={z.id}>{z.name}</option>)}</select></label>
      <label>Categoria<select value={category} onChange={e => setCategory(e.target.value)}><option value="">Tutte</option>
        {CATEGORY_DEFS.map(c => <option key={c.value} value={c.value}>{c.label}</option>)}</select></label>
      <p className="muted">{rows.length} elementi selezionati</p>
      {(error || loadError) && <p role="alert">Dati non disponibili per l’esportazione.</p>}
      <div className="flex flex-wrap gap-3">
        <button disabled={!edition || loading || error || Boolean(loadError)} className="primary-link" onClick={csv}>Scarica CSV</button>
        <button disabled={!edition || loading || !svg || error || Boolean(loadError)} className="primary-link" onClick={() => window.print()}>Stampa / salva PDF</button>
      </div>
    </section>
    <section className="print-sheet">
      <h1>StregaControl · {edition?.name} {edition?.year}</h1>
      <p>{new Date().toLocaleDateString('it-IT')} · {zoneLabel} · {categoryLabel}</p>
      <svg viewBox={`0 0 ${parsed.width} ${parsed.height}`} width="100%" role="img" aria-label="Mappa esportata">
        {parsed.artwork}
        {!category && poi.filter(p => !zone || p.zone_id === zone).map(p => <circle key={p.id}
          cx={p.x*parsed.width} cy={p.y*parsed.height} r={Math.max(parsed.width/250,2)} fill="#0F766E" stroke="white" />)}
        {rows.map(e => <circle key={e.id} cx={e.x*parsed.width} cy={e.y*parsed.height} r={Math.max(parsed.width/250,2)}
          fill={CATEGORY_DEFS.find(c => c.value === e.category)?.dot ?? '#7C3AED'} stroke="white" />)}
      </svg>
      <p>POI #0F766E · {CATEGORY_DEFS.map(c => c.label + ' ' + c.dot).join(' · ')}</p>
      <h2>Riepilogo per il service</h2>
      <table><thead><tr><th>Nome</th><th>Categoria</th><th>Zona</th><th>Quantità</th><th>Stato</th></tr></thead>
        <tbody>{rows.map(e => <tr key={e.id}><td>{e.name}</td><td>{e.category}</td><td>{nameOfZone(e.zone_id)}</td>
          <td>{e.quantity ?? '—'}</td><td>{e.status}</td></tr>)}</tbody></table>
    </section>
  </main>
}
