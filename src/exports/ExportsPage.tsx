import { useEffect, useMemo, useState } from 'react'
import { useAuth } from '@/auth/AuthContext'
import { useEdition } from '@/editions/EditionContext'
import { useElements } from '@/elements/useElements'
import { CATEGORY_DEFS } from '@/elements/catalog'
import { supabase } from '@/db/supabaseClient'
import { parseBaseMapSvg } from '@/map/parseSvg'
import { downloadCsv } from '@/inventory/downloadCsv'
import type { Zone } from '@/types'
import { layoutMapLabels } from './mapLabels'

export default function ExportsPage() {
  const { role } = useAuth()
  const { edition } = useEdition()
  const allowed = role === 'admin' || role === 'organizer'
  const { elements, loading, loadError } = useElements(allowed ? edition?.id ?? null : null)
  const [zones,setZones] = useState<Zone[]>([])
  const [svg,setSvg] = useState('')
  const [zone,setZone] = useState('')
  const [category,setCategory] = useState('')
  const [error,setError] = useState(false)
  useEffect(() => {
    let cancelled = false
    setSvg(''); setZones([]); setZone(''); setCategory(''); setError(false)
    if (edition && allowed) void Promise.all([
      supabase.from('base_maps').select('svg_data').eq('id',edition.base_map_id).single(),
      supabase.from('zones').select('*').eq('edition_id',edition.id),
    ]).then(([m,z]) => {
      if (!cancelled) {
        setSvg(m.data?.svg_data ?? ''); setZones((z.data ?? []) as Zone[])
        setError(Boolean(m.error || z.error))
      }
    }).catch(() => { if (!cancelled) setError(true) })
    return () => { cancelled = true }
  }, [edition, allowed])
  const parsed = useMemo(() => parseBaseMapSvg(svg), [svg])
  const rows = elements.filter(e => (!zone || e.zone_id === zone) && (!category || e.category === category))
  const zoneLabel = zones.find(z => z.id === zone)?.name ?? 'Tutte le zone'
  const categoryLabel = CATEGORY_DEFS.find(c => c.value === category)?.label ?? 'Tutte le categorie'
  const nameOfZone = (id: string | null) => zones.find(z => z.id === id)?.name ?? 'Fuori zona'
  const radius = Math.max(parsed.width / 150, 2)
  const labels = layoutMapLabels(rows, parsed.width, parsed.height, radius)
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
      {(error || loadError) && <p role="alert">Dati non disponibili per l'esportazione.</p>}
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
        {rows.filter(e => e.type === 'passacavi' && e.end_x != null && e.end_y != null).map(e =>
          <line key={'segment-' + e.id} x1={e.x * parsed.width} y1={e.y * parsed.height}
            x2={e.end_x! * parsed.width} y2={e.end_y! * parsed.height}
            stroke="#ea580c" strokeWidth={radius * .45} strokeDasharray={radius * .5} />)}
        {labels.map((p, i) => <g key={rows[i].id}>
          <line x1={p.x} y1={p.y} x2={p.labelX} y2={p.labelY} stroke="#334155" strokeWidth={radius * 0.18} />
          <circle cx={p.x} cy={p.y} r={radius * 0.22} fill="#334155" />
          <circle cx={p.labelX} cy={p.labelY} r={radius}
            fill={CATEGORY_DEFS.find(c => c.value === rows[i].category)?.dot ?? '#7C3AED'} stroke="white" strokeWidth={radius * 0.12} />
          <text x={p.labelX} y={p.labelY} textAnchor="middle" dominantBaseline="central"
            fontSize={radius * 1.15} fontWeight="bold" fill="#111827" stroke="white" strokeWidth={radius * 0.1}
            paintOrder="stroke">{p.number}</text>
        </g>)}
      </svg>
      <p>I numeri sulla mappa corrispondono al riepilogo per il service.</p>
      <div className="print-legend">{CATEGORY_DEFS.map(c => <span key={c.value}>
        <i style={{ backgroundColor: c.dot }} /> {c.label}
      </span>)}</div>
      <h2>Riepilogo per il service</h2>
      <table><thead><tr><th>N.</th><th>Nome</th><th>Categoria</th><th>Zona</th><th>Quantità</th><th>Stato</th></tr></thead>
        <tbody>{rows.map((e, i) => <tr key={e.id}><td>{i + 1}</td><td>{e.name}</td><td>{e.category}</td><td>{nameOfZone(e.zone_id)}</td>
          <td>{e.quantity ?? '-'}</td><td>{e.status}</td></tr>)}</tbody></table>
    </section>
  </main>
}
