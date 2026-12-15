import { useEffect, useRef, useState } from 'react'
import type { Category } from '@/types'
import { CATEGORY_DEFS, getCategoryDef } from './catalog'
import { TypeIcon } from './icons'

export interface PendingPlacement { category: Category; type: string }
interface Props {
  onPick: (placement: PendingPlacement) => void
  onCancel: () => void
  placing: PendingPlacement | null
  onCancelPlacing: () => void
}

export function AddElementSheet({ onPick, onCancel, placing, onCancelPlacing }: Props) {
  const [category, setCategory] = useState<Category | 'all'>('all')
  const [query, setQuery] = useState('')
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const el = dialog.current
    if (!placing) el?.showModal()
    return () => { el?.close() }
  }, [placing])
  if (placing) {
    const type = getCategoryDef(placing.category).types.find(t => t.value === placing.type)
    return <div className="placement-hint" role="status">
      <div><strong>{type?.label ?? 'Elemento'}</strong><small>{placing.type === 'passacavi'
        ? 'Tocca inizio e fine sulla mappa.' : 'Tocca la mappa per scegliere la posizione.'}</small></div>
      <button className="quiet-button" onClick={onCancelPlacing}>Annulla</button>
    </div>
  }
  const items = CATEGORY_DEFS.filter(c => category === 'all' || c.value === category)
    .flatMap(c => c.types.map(t => ({ ...t, category: c.value, categoryLabel: c.label, color: c.dot })))
    .filter(t => (t.label + ' ' + t.categoryLabel).toLowerCase().includes(query.trim().toLowerCase()))
  return <dialog ref={dialog} className="element-picker-dialog"
    onCancel={e => { e.preventDefault(); onCancel() }}>
    <div className="element-picker-head"><div><p className="eyebrow">Mappa</p><h2>Aggiungi elemento</h2></div>
      <button className="quiet-button" onClick={onCancel}>Chiudi</button></div>
    <p className="muted">Scegli un elemento dal catalogo, poi posizionalo sulla mappa.</p>
    <label className="picker-search">Cerca nel catalogo
      <input value={query} onChange={e => setQuery(e.target.value)} placeholder="Nome o categoria" />
    </label>
    <div className="picker-tabs" aria-label="Categorie">
      <button aria-pressed={category === 'all'} onClick={() => setCategory('all')}>Tutti</button>
      {CATEGORY_DEFS.map(c => <button key={c.value} aria-pressed={category === c.value}
        onClick={() => setCategory(c.value)}>{c.label}</button>)}
    </div>
    <div className="picker-items">
      {items.map(t => <button key={t.category + ':' + t.value} onClick={() => onPick({ category: t.category, type: t.value })}>
        <span className="picker-icon" style={{ backgroundColor: t.color }}>
          <svg viewBox="0 0 32 32" width="22" height="22" aria-hidden="true">
            <g transform="translate(16 16)"><TypeIcon type={t.value} category={t.category} size={22} /></g>
          </svg>
        </span>
        <span><strong>{t.label}</strong><small>{t.categoryLabel}</small></span>
      </button>)}
      {!items.length && <p className="muted">Nessun elemento trovato.</p>}
    </div>
  </dialog>
}
