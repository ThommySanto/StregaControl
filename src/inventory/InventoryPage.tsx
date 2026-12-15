import { useSearchParams } from 'react-router-dom'
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useEdition } from '@/editions/EditionContext'
import { useAuth } from '@/auth/AuthContext'
import { useElements } from '@/elements/useElements'
import { CATEGORY_DEFS } from '@/elements/catalog'
import { ElementDetailsPanel } from '@/elements/ElementDetailsPanel'
import { STATUS_LABELS, type MapElement, type Zone } from '@/types'
import { useEffect } from 'react'
import { supabase } from '@/db/supabaseClient'
import { downloadCsv } from './downloadCsv'
import { useMemberNames } from '@/auth/useMemberNames'

export default function InventoryPage() {
  const { edition } = useEdition()
  const { role, session } = useAuth()
  const memberNames = useMemberNames()
  const canEdit = role === 'admin' || role === 'organizer' || role === 'collaborator'
  const { elements, loading, loadError, stale, refresh, updateElement, deleteElement, duplicateElement } = useElements(edition?.id ?? null)
  const [zones, setZones] = useState<Zone[]>([])
  const [zoneError, setZoneError] = useState(false)
  const [query, setQuery] = useState('')
  const [params] = useSearchParams()
  const [category, setCategory] = useState(params.get('categoria') ?? '')
  const [zone, setZone] = useState('')
  const [status, setStatus] = useState('')
  const [assignee, setAssignee] = useState('')
  const [members, setMembers] = useState<{user_id:string;email:string}[]>([])
  const [sort, setSort] = useState('name')
  const [selected, setSelected] = useState<MapElement | null>(null)
  const [checked, setChecked] = useState<string[]>([])
  const [message, setMessage] = useState('')
  useEffect(() => {
    let cancelled = false
    setZones([]); setZoneError(false); setChecked([]); setSelected(null)
    if (edition) void supabase.from('zones').select('*').eq('edition_id', edition.id).then(({ data, error }) => {
      if (!cancelled) { setZones((data ?? []) as Zone[]); setZoneError(Boolean(error)) }
    })
    return () => { cancelled = true }
  }, [edition])
  useEffect(() => {
    let cancelled = false
    if (role === 'admin' || role === 'organizer') void supabase.rpc('organizational_members').then(({data}) => {
      if (!cancelled) setMembers(data ?? [])
    })
    return () => { cancelled = true }
  }, [role])
  const visible = useMemo(() => elements.filter(el =>
    (!category || el.category === category) && (!zone || el.zone_id === zone) &&
    (!status || el.status === status) && (!assignee || el.assigned_to === assignee) &&
    (el.name + ' ' + el.type).toLowerCase().includes(query.toLowerCase())
  ).sort((a,b) => sort === 'category' ? a.category.localeCompare(b.category) : a.name.localeCompare(b.name)),
  [elements, category, zone, status, assignee, query, sort])
  useEffect(() => { setChecked([]) }, [category, zone, status, assignee, query])
  const hasFilters = Boolean(query || category || zone || status || assignee)
  function clearFilters() {
    setQuery(''); setCategory(''); setZone(''); setStatus(''); setAssignee('')
  }
  const mayEdit = (el: MapElement) => canEdit && (role !== 'collaborator' || el.assigned_to === session?.user.id)
  const zoneName = (id: string | null) => zones.find(z => z.id === id)?.name ?? 'Senza zona'
  function exportRows() {
    const rows = checked.length ? visible.filter(el => checked.includes(el.id)) : visible
    downloadCsv('inventario-' + (edition?.year ?? '') + '.csv', [
      ['Nome','Categoria','Tipo','Zona','Quantità'], ...rows.map(el => [el.name,el.category,el.type,zoneName(el.zone_id),el.quantity]),
    ])
  }
  async function quantity(el: MapElement) {
    const input = window.prompt('Quantità intera positiva', String(el.quantity ?? 1))
    if (input === null) return
    const n = Number(input)
    if (!Number.isSafeInteger(n) || n < 1 || n > 100000) { setMessage('Quantità non valida.'); return }
    setMessage(await updateElement(el.id, { quantity: n }) ? 'Quantità aggiornata.' : 'Salvataggio non riuscito. Ricarica e verifica eventuali conflitti.')
  }
  return <main className="page-content">
    <div className="page-heading"><div><p className="eyebrow">{edition?.name ?? 'Edizione'}</p><h1>Inventario</h1></div>
      {(role === 'admin' || role === 'organizer') && <button className="primary-link" onClick={exportRows}>Esporta CSV</button>}
    </div>
    {stale && <button className="quiet-button" onClick={() => {
      if (window.confirm('Ricaricare e chiudere la scheda aperta?')) { setSelected(null); refresh() }
    }}>Sono disponibili nuove modifiche · Ricarica</button>}
    <section className="surface form-stack">
      <input placeholder="Cerca elemento" aria-label="Cerca elemento" value={query} onChange={e => setQuery(e.target.value)} />
      <div className="flex flex-wrap gap-3">
        <select aria-label="Categoria" value={category} onChange={e => setCategory(e.target.value)}>
          <option value="">Tutte le categorie</option>{CATEGORY_DEFS.map(c => <option key={c.value} value={c.value}>{c.label}</option>)}
        </select>
        <select aria-label="Zona" value={zone} onChange={e => setZone(e.target.value)}>
          <option value="">Tutte le zone</option>{zones.map(z => <option key={z.id} value={z.id}>{z.name}</option>)}
        </select>
        <select aria-label="Stato" value={status} onChange={e => setStatus(e.target.value)}>
          <option value="">Tutti gli stati</option>{Object.entries(STATUS_LABELS).map(([v,l]) => <option key={v} value={v}>{l}</option>)}
        </select>
        <select aria-label="Responsabile" value={assignee} onChange={e => setAssignee(e.target.value)}>
          <option value="">Tutti i responsabili</option>
          {members.length ? members.map(m => <option key={m.user_id} value={m.user_id}>{memberNames[m.user_id] ?? 'Membro senza nickname'}</option>) :
            <option value={session?.user.id}>Assegnati a me</option>}
        </select>
        <select aria-label="Ordina" value={sort} onChange={e => setSort(e.target.value)}>
          <option value="name">Ordina per nome</option><option value="category">Ordina per categoria</option>
        </select>
      </div>
    </section>
    {!loading && !loadError && <div className="inventory-results" role="status">
      <span>{visible.length} {visible.length === 1 ? 'elemento trovato' : 'elementi trovati'}</span>
      {hasFilters && <button className="quiet-button" onClick={clearFilters}>Azzera filtri</button>}
    </div>}
    {checked.length > 0 && <p role="status">{checked.length} elementi selezionati per l'esportazione. <button className="quiet-button" onClick={() => setChecked([])}>Deseleziona</button></p>}
    {message && <p role="status">{message}</p>}
    {zoneError && <p role="alert">Zone non disponibili.</p>}
    {loading ? <p>Caricamento…</p> : loadError ? <p role="alert">{loadError}</p> :
      <div className="surface inventory-table-wrap"><table className="data-table inventory-table" aria-label="Elementi dell'inventario">
        <thead><tr><th><input type="checkbox" aria-label="Seleziona risultati" checked={visible.length > 0 && visible.every(e => checked.includes(e.id))}
          onChange={e => setChecked(e.target.checked ? visible.map(v => v.id) : [])} /></th>
          <th>Nome</th><th>Categoria</th><th>Zona</th><th>Stato</th><th>Quantità</th><th>Posizione</th></tr></thead>
        <tbody>{visible.map(el => <tr key={el.id}>
          <td data-label="Seleziona"><input type="checkbox" aria-label={'Seleziona ' + el.name} checked={checked.includes(el.id)}
            onChange={e => setChecked(prev => e.target.checked ? [...prev,el.id] : prev.filter(id => id !== el.id))} /></td>
          <td data-label="Nome"><button className="underline" onClick={() => setSelected(el)}>{el.name}</button></td>
          <td data-label="Categoria">{CATEGORY_DEFS.find(c => c.value === el.category)?.label ?? el.category}</td>
          <td data-label="Zona">{zoneName(el.zone_id)}</td><td data-label="Stato">{STATUS_LABELS[el.status] ?? el.status}</td>
          <td data-label="Quantità">{el.quantity ?? '-'} {mayEdit(el) && <button className="quiet-button" onClick={() => quantity(el)}>Modifica</button>}</td>
          <td data-label="Posizione"><Link className="underline" to={'/mappa?elemento=' + el.id}>Mappa</Link></td>
        </tr>)}</tbody>
      </table>{!visible.length && <p>Nessun elemento trovato.</p>}</div>}
    {selected && <ElementDetailsPanel key={selected.id} canEdit={mayEdit(elements.find(e => e.id === selected.id) ?? selected)}
      element={elements.find(e => e.id === selected.id) ?? selected} zones={zones} onClose={() => setSelected(null)}
      onSave={updateElement} onDelete={async id => { if (await deleteElement(id)) setSelected(null); else setMessage('Eliminazione non riuscita.') }}
      onDuplicate={id => { void duplicateElement(id).then(result => { setMessage(result ? 'Elemento duplicato.' : 'Duplicazione non riuscita.'); if (result) setSelected(null) }) }} />}
  </main>
}
