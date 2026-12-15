import { useEffect, useState, type FormEvent } from 'react'
import { useEdition } from '@/editions/EditionContext'
import { useAuth } from '@/auth/AuthContext'
import { supabase } from '@/db/supabaseClient'
import type { Poi, Zone } from '@/types'
import { MapPositionPicker } from '@/map/MapPositionPicker'
import { suggestZone } from '@/map/zoneGeometry'

const kinds: Record<string,string> = {
  pin: 'Punto', ingressi: 'Ingressi', informazioni: 'Informazioni', servizi: 'Servizi',
  ritrovo: 'Ritrovo', personale: 'Accessi personale', assistenza: 'Assistenza',
}
export default function PoiPage() {
  const { edition } = useEdition()
  const { role } = useAuth()
  const manage = role === 'admin' || role === 'organizer'
  const [items, setItems] = useState<Poi[]>([])
  const [zones, setZones] = useState<Zone[]>([])
  const [editing, setEditing] = useState<Poi | 'new' | null>(null)
  const [name, setName] = useState('')
  const [icon, setIcon] = useState('pin')
  const [description, setDescription] = useState('')
  const [hours, setHours] = useState('')
  const [zone, setZone] = useState('')
  const [point, setPoint] = useState<{ x: number; y: number } | null>(null)
  const [svg, setSvg] = useState('')
  const [message, setMessage] = useState('')
  const [loading, setLoading] = useState(true)
  const [revision, setRevision] = useState(0)
  useEffect(() => {
    let cancelled = false
    setItems([]); setZones([]); setEditing(null); setLoading(Boolean(edition))
    if (edition) void Promise.all([
      supabase.from('poi').select('*').eq('edition_id', edition.id).order('name'),
      supabase.from('zones').select('*').eq('edition_id', edition.id),
    ]).then(([p,z]) => {
      if (cancelled) return
      if (p.error || z.error) setMessage('Impossibile caricare i punti di interesse.')
      setItems((p.data ?? []) as Poi[]); setZones((z.data ?? []) as Zone[]); setLoading(false)
    })
    if (edition) void supabase.from('base_maps').select('svg_data').eq('id', edition.base_map_id).single()
      .then(({ data, error }) => {
        if (!cancelled) {
          setSvg(data?.svg_data ?? '')
          if (error) setMessage('Mappa non disponibile.')
        }
      })
    return () => { cancelled = true }
  }, [edition, revision])
  function edit(item: Poi | 'new') {
    setEditing(item); setMessage('')
    const p = item === 'new' ? null : item
    setName(p?.name ?? ''); setIcon(p?.icon ?? 'pin'); setDescription(p?.description ?? '')
    setHours(p?.opening_hours ?? ''); setZone(p?.zone_id ?? '')
    setPoint(p ? { x: p.x, y: p.y } : null)
  }
  async function save(e: FormEvent) {
    e.preventDefault()
    if (!edition || !editing) return
    if (!point) { setMessage('Seleziona una posizione sulla mappa.'); return }
    const patch = { name: name.trim(), icon, description: description.trim() || null,
      opening_hours: hours.trim() || null, zone_id: zone || null, x: point.x, y: point.y }
    const res = editing === 'new'
      ? await supabase.from('poi').insert({ ...patch, edition_id: edition.id }).select('id').single()
      : await supabase.from('poi').update(patch).eq('id', editing.id).eq('edition_id', edition.id)
        .eq('updated_at', editing.updated_at).select('id').maybeSingle()
    if (res.error || !res.data) { setMessage('Salvataggio non riuscito. Ricarica e verifica eventuali conflitti.'); return }
    setEditing(null); setMessage('Punto salvato.'); setRevision(n => n + 1)
  }
  async function remove(item: Poi) {
    if (!edition || !window.confirm('Eliminare questo punto di interesse?')) return
    const { data, error } = await supabase.from('poi').delete().eq('id', item.id).eq('edition_id', edition.id)
      .eq('updated_at', item.updated_at).select('id').maybeSingle()
    if (error || !data) setMessage('Eliminazione non riuscita.')
    else { setMessage('Punto eliminato.'); setRevision(n => n + 1) }
  }
  return <main className="page-content"><div className="page-heading"><h1>Punti di interesse</h1>
    {manage && edition && <button className="primary-link" onClick={() => edit('new')}>Aggiungi</button>}</div>
    {message && <p role="status">{message}</p>}
    {editing && <form className="surface form-stack" onSubmit={save}>
      <label>Nome<input required maxLength={200} value={name} onChange={e => setName(e.target.value)} /></label>
      <label>Tipo<select value={icon} onChange={e => setIcon(e.target.value)}>
        {!kinds[icon] && <option value={icon}>{icon}</option>}
        {Object.entries(kinds).map(([v,l]) => <option key={v} value={v}>{l}</option>)}</select></label>
      <label>Zona<select value={zone} onChange={e => setZone(e.target.value)}><option value="">Nessuna</option>
        {zones.map(z => <option key={z.id} value={z.id}>{z.name}</option>)}</select></label>
      <label>Descrizione<textarea maxLength={5000} value={description} onChange={e => setDescription(e.target.value)} /></label>
      <label>Orari<input maxLength={500} value={hours} onChange={e => setHours(e.target.value)} /></label>
      {svg ? <MapPositionPicker key={edition?.base_map_id} svg={svg} point={point} onChange={p => {
        setPoint(p)
        const suggestion = suggestZone(edition?.base_map_id ?? '', p.x, p.y)
        if (suggestion.kind === 'zone') setZone(zones.find(z => z.name.toLowerCase() === suggestion.name.toLowerCase())?.id ?? '')
        else if (suggestion.kind === 'outside') setZone('')
        else if (suggestion.kind === 'boundary') setMessage('Punto vicino al confine. Verifica la zona selezionata.')
      }} /> : <p role="status">Caricamento della mappa.</p>}
      <div className="flex gap-3"><button className="primary-link" disabled={!point}>Salva</button>
        <button type="button" className="quiet-button" onClick={() => setEditing(null)}>Annulla</button></div>
    </form>}
    {loading ? <p>Caricamento…</p> : items.length ? items.map(p => <article key={p.id} className="surface">
      <h2 className="section-title">{p.name}</h2><p>{kinds[p.icon] ?? p.icon} · {zones.find(z => z.id === p.zone_id)?.name ?? 'Senza zona'}</p>
      <p className="muted">{p.description} {p.opening_hours}</p>
      {manage && <div className="mt-3 flex gap-4"><button className="quiet-button" onClick={() => edit(p)}>Modifica</button>
        <button className="quiet-button" onClick={() => remove(p)}>Elimina</button></div>}
    </article>) : <p>Nessun punto di interesse.</p>}
  </main>
}
