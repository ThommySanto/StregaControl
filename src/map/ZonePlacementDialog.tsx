import { useEffect, useRef, useState, type FormEvent } from 'react'
import type { Zone } from '@/types'
import type { ZoneSuggestion } from './zoneGeometry'

interface Props {
  name: string
  zones: Zone[]
  initialZoneId: string | null
  suggestion: ZoneSuggestion['kind']
  onCancel: () => void
  quantityEnabled?: boolean
  onConfirm: (zoneId: string | null, quantity: number, repeat: boolean) => Promise<boolean>
}

const OUTSIDE = '__outside__'

export function ZonePlacementDialog({ name, zones, initialZoneId, suggestion, onCancel, onConfirm, quantityEnabled }: Props) {
  const [quantity, setQuantity] = useState(1)
  const [zoneId, setZoneId] = useState(suggestion === 'outside' ? OUTSIDE :
    initialZoneId && zones.some(z => z.id === initialZoneId) ? initialZoneId : '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const el = dialog.current
    el?.showModal()
    return () => { el?.close() }
  }, [])
  async function submit(e: FormEvent) {
    e.preventDefault()
    if (busy || !zoneId || !Number.isSafeInteger(quantity) || quantity < 1 || quantity > 100000) return
    setBusy(true); setError('')
    try {
      const repeat = (e.nativeEvent as SubmitEvent).submitter?.getAttribute('value') === 'repeat'
      if (await onConfirm(zoneId === OUTSIDE ? null : zoneId, quantity, repeat)) return
      setError('Salvataggio non riuscito. Verifica la connessione e riprova.')
    } catch { setError('Salvataggio non riuscito. Riprova.') }
    setBusy(false)
  }
  return <dialog ref={dialog} className="zone-placement-dialog"
    onCancel={e => { e.preventDefault(); if (!busy) onCancel() }}>
    <form onSubmit={submit}>
      <p className="eyebrow">Posizione sulla mappa</p>
      <h2>Conferma zona</h2>
      <p>Verifica la zona per <strong>{name}</strong>. La posizione sarà salvata dopo la conferma.</p>
      {suggestion === 'boundary' && <p role="status">Il punto è vicino a un confine. Scegli la zona corretta.</p>}
      {quantityEnabled && <label>Quantità
        <input type="number" min={1} max={100000} step={1} required value={quantity}
          onChange={e => setQuantity(Number(e.target.value))} />
      </label>}
      <label>Zona
        <select value={zoneId} onChange={e => setZoneId(e.target.value)} required disabled={busy}>
          <option value="">Scegli una zona</option>
          {zones.map(z => <option key={z.id} value={z.id}>{z.name}</option>)}
          <option value={OUTSIDE}>Fuori zona</option>
        </select>
      </label>
      {error && <p role="alert">{error}</p>}
      <div className="zone-placement-actions">
        <button type="button" onClick={onCancel} disabled={busy}>Annulla</button>
        {quantityEnabled && <button type="submit" value="repeat" disabled={busy || !zoneId}>Salva e aggiungi</button>}
        <button className="primary-link" disabled={busy || !zoneId}>{busy ? 'Salvataggio...' : 'Conferma e salva'}</button>
      </div>
    </form>
  </dialog>
}
