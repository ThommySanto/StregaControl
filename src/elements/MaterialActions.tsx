import { useState } from 'react'
import type { MapElement } from '@/types'

export function compatibleMaterials(a: MapElement, b: MapElement) {
  return a.id !== b.id && a.edition_id === b.edition_id && a.type !== 'passacavi' &&
    a.category === b.category && a.type === b.type && a.name === b.name &&
    a.notes === b.notes && a.status === b.status && a.assigned_to === b.assigned_to &&
    (a.quantity ?? 1) + (b.quantity ?? 1) <= 100000
}

export function MaterialActions({ element, candidates, onSplit, onMerge }: {
  element: MapElement; candidates: MapElement[]
  onSplit: (quantity: number) => void; onMerge: (source: string) => Promise<boolean>
}) {
  const [quantity, setQuantity] = useState(1)
  const [source, setSource] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const options = candidates.filter(e => compatibleMaterials(element, e))
  if (element.type === 'passacavi') return null
  return <section className="material-actions">
    {(element.quantity ?? 1) > 1 && <div>
      <label>Quantità da spostare <input type="number" min={1} max={(element.quantity ?? 1) - 1}
        step={1} value={quantity} onChange={e => setQuantity(Number(e.target.value))} /></label>
      <button className="quiet-button" disabled={!Number.isInteger(quantity) || quantity < 1 || quantity >= (element.quantity ?? 1)}
        onClick={() => onSplit(quantity)}>Dividi gruppo</button>
    </div>}
    {options.length > 0 && <div>
      <label>Unisci a questa posizione
        <select value={source} onChange={e => setSource(e.target.value)}>
          <option value="">Scegli il gruppo da unire</option>
          {options.map(e => <option key={e.id} value={e.id}>{e.name} · ×{e.quantity ?? 1} · {e.id.slice(0, 6)}</option>)}
        </select>
      </label>
      <button className="quiet-button" disabled={!source || busy} onClick={async () => {
        if (!window.confirm('Unire il gruppo scelto a questa posizione?')) return
        setBusy(true)
        const ok = await onMerge(source)
        setMessage(ok ? 'Gruppi uniti.' : 'Unione non riuscita. Ricarica e verifica i dati.')
        setBusy(false); if (ok) setSource('')
      }}>Unisci gruppi</button>
    </div>}
    {message && <p role="status">{message}</p>}
  </section>
}
