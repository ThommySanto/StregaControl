import { useMemo, useState } from 'react'
import { CATEGORY_DEFS, getCategoryDef } from '@/elements/catalog'
import { STATUS_LABELS, type Category, type MapElement, type OrganizationStatus, type Zone } from '@/types'
import { canMarkReady, filterSurveyElements, surveyProgress } from './survey'

interface ListProps {
  elements: MapElement[]
  zones: Zone[]
  zoneId: string
  onSelect: (element: MapElement) => void
  onClose: () => void
}

export function SurveyList({ elements, zones, zoneId, onSelect, onClose }: ListProps) {
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState<Category | ''>('')
  const [status, setStatus] = useState<OrganizationStatus | ''>('')
  const visible = useMemo(() => filterSurveyElements(elements, zoneId, { query, category, status }),
    [elements, zoneId, query, category, status])
  const progress = surveyProgress(elements, zoneId)
  return <section className="survey-list" aria-label="Materiali del sopralluogo">
    <div className="survey-panel-heading">
      <div><p className="eyebrow">Sopralluogo</p><h2>Materiali</h2></div>
      <button className="quiet-button" onClick={onClose}>Chiudi elenco</button>
    </div>
    <div className="survey-progress">
      <span>{progress.ready} di {progress.total} schede pronte o completate</span>
      {progress.total > 0 && <progress aria-label="Avanzamento delle schede" value={progress.ready} max={progress.total} />}
    </div>
    <label>Cerca materiale
      <input value={query} onChange={e => setQuery(e.target.value)} placeholder="Nome o tipo" />
    </label>
    <div className="survey-list-filters">
      <label>Categoria<select value={category} onChange={e => setCategory(e.target.value as Category | '')}>
        <option value="">Tutte</option>
        {CATEGORY_DEFS.map(c => <option key={c.value} value={c.value}>{c.label}</option>)}
      </select></label>
      <label>Stato<select value={status} onChange={e => setStatus(e.target.value as OrganizationStatus | '')}>
        <option value="">Tutti</option>
        {Object.entries(STATUS_LABELS).map(([v, label]) => <option key={v} value={v}>{label}</option>)}
      </select></label>
    </div>
    <p role="status" className="survey-muted">{visible.length} {visible.length === 1 ? 'scheda' : 'schede'}</p>
    {visible.length === 0 && <p>Nessun materiale trovato. Cambia zona o azzera i filtri.</p>}
    {(query || category || status) && <button className="quiet-button"
      onClick={() => { setQuery(''); setCategory(''); setStatus('') }}>Azzera filtri elenco</button>}
    <ul className="survey-list-items">
      {visible.map(el => <li key={el.id}><button onClick={() => onSelect(el)}>
        <span className="survey-dot" style={{ background: getCategoryDef(el.category).dot }} />
        <span><strong>{el.name}</strong><small>{zones.find(z => z.id === el.zone_id)?.name ?? 'Fuori zona'} · {STATUS_LABELS[el.status]}</small></span>
        <span className="survey-quantity">×{el.quantity ?? 1}</span>
      </button></li>)}
    </ul>
  </section>
}

interface DetailProps {
  element: MapElement
  zoneName: string
  mayEdit: boolean
  saving: boolean
  onClose: () => void
  onDetails: () => void
  onReady: () => void
}

export function SurveyDetail({ element, zoneName, mayEdit, saving, onClose, onDetails, onReady }: DetailProps) {
  return <section className="survey-detail" aria-label="Materiale selezionato">
    <div className="survey-panel-heading">
      <div><p className="eyebrow">{getCategoryDef(element.category).label}</p><h2>{element.name}</h2></div>
      <button className="quiet-button" onClick={onClose}>Chiudi</button>
    </div>
    <p>{zoneName} · Quantità {element.quantity ?? 1}</p>
    <p>Stato <strong>{STATUS_LABELS[element.status]}</strong></p>
    {element.notes && <p className="survey-notes">{element.notes}</p>}
    <div className="survey-detail-actions">
      {canMarkReady(element, mayEdit) && <button className="primary-link" disabled={saving} onClick={onReady}>
        {saving ? 'Salvataggio…' : 'Segna come pronto'}
      </button>}
      <button className="quiet-button" onClick={onDetails}>Apri scheda completa</button>
    </div>
  </section>
}
