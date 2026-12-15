import { useEffect, useRef, useState, type FormEvent } from 'react'
import type { Zone } from '@/types'

interface Props {
  name: string
  zones: Zone[]
  initialZoneId: string | null
  onCancel: () => void
  onConfirm: (zoneId: string | null) => Promise<boolean>
}

export function ZonePlacementDialog({ name, zones, initialZoneId, onCancel, onConfirm }: Props) {
  const [zoneId, setZoneId] = useState(initialZoneId && zones.some(z => z.id === initialZoneId) ? initialZoneId : '')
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
    if (busy || (zones.length > 0 && !zoneId)) return
    setBusy(true); setError('')
    try {
      if (await onConfirm(zoneId || null)) return
      setError('Salvataggio non riuscito. Verifica la connessione e riprova.')
    } catch { setError('Salvataggio non riuscito. Riprova.') }
    setBusy(false)
  }
  return <dialog ref={dialog} className="zone-placement-dialog"
    onCancel={e => { e.preventDefault(); if (!busy) onCancel() }}>
    <form onSubmit={submit}>
      <p className="eyebrow">Posizione sulla mappa</p>
      <h2>Conferma zona</h2>
      <p>Seleziona la zona corretta per <strong>{name}</strong>. La posizione sulla mappa verrà salvata dopo la conferma.</p>
      {zones.length ? <label>Zona
        <select value={zoneId} onChange={e => setZoneId(e.target.value)} required disabled={busy}>
          <option value="">Scegli una zona</option>
          {zones.map(z => <option key={z.id} value={z.id}>{z.name}</option>)}
        </select>
      </label> : <p>Nessuna zona disponibile. L'elemento resterà senza zona.</p>}
      {error && <p role="alert">{error}</p>}
      <div className="zone-placement-actions">
        <button type="button" onClick={onCancel} disabled={busy}>Annulla</button>
        <button className="primary-link" disabled={busy || (zones.length > 0 && !zoneId)}>{busy ? 'Salvataggio…' : 'Conferma e salva'}</button>
      </div>
    </form>
  </dialog>
}
