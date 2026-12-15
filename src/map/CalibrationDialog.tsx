import { useMemo, useRef, useState } from 'react'
import { supabase } from '@/db/supabaseClient'
import { parseBaseMapSvg } from './parseSvg'
import { calibrate, MAX_CHECK_ERROR, type ControlPoint } from './georeference'

interface Props {
  editionId: string
  svgData: string
  points: ControlPoint[]
  onSaved: (points: ControlPoint[]) => void
  onClose: () => void
}

export function CalibrationDialog({ editionId, svgData, points, onSaved, onClose }: Props) {
  const { width, height, artwork } = useMemo(() => parseBaseMapSvg(svgData), [svgData])
  const [draft, setDraft] = useState(points)
  const [selected, setSelected] = useState<{ x: number; y: number } | null>(null)
  const [lat, setLat] = useState('')
  const [lon, setLon] = useState('')
  const [label, setLabel] = useState('')
  const [kind, setKind] = useState<'fit' | 'check'>('fit')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const svg = useRef<SVGSVGElement>(null)
  const result = calibrate(draft)
  const canSave = Boolean(result && result.checkError <= MAX_CHECK_ERROR)

  function add() {
    const latitude = Number(lat), longitude = Number(lon)
    if (!selected || !lat.trim() || !lon.trim() || !label.trim() ||
      !Number.isFinite(latitude) || !Number.isFinite(longitude) ||
      Math.abs(latitude) >= 85 || Math.abs(longitude) > 180) {
      setNotice('Seleziona un punto e inserisci nome, latitudine e longitudine valide.'); return
    }
    if (draft.length >= 100 || draft.some(p => Math.hypot(p.x - selected.x, p.y - selected.y) < 0.00001)) {
      setNotice('Punto duplicato o limite raggiunto.'); return
    }
    setDraft([...draft, { ...selected, lat: latitude, lon: longitude, label: label.trim(), kind }])
    setSelected(null); setLat(''); setLon(''); setLabel(''); setNotice('')
  }

  async function save() {
    if (!canSave || !window.confirm('Salvare questa calibrazione per questa edizione GPS?')) return
    setBusy(true); setNotice('')
    try {
      const { error } = await supabase.rpc('save_map_calibration', { p_edition: editionId, p_points: draft })
      if (error) { setNotice('Salvataggio non riuscito. Verifica i permessi e riprova.'); return }
      onSaved(draft); onClose()
    } catch { setNotice('Connessione non disponibile.') }
    finally { setBusy(false) }
  }

  return <div className="gps-overlay" role="dialog" aria-modal="true" aria-label="Calibrazione GPS">
    <div className="gps-dialog">
      <div className="element-picker-head"><h2>Calibrazione GPS</h2>
        <button className="quiet-button" onClick={onClose}>Chiudi</button></div>
      <p>Seleziona un riferimento riconoscibile sulla mappa e inserisci le coordinate geografiche verificate in gradi decimali WGS84. Usa punti di controllo separati per la verifica.</p>
      <p><a href="https://www.regione.marche.it/Regione-Utile/Ambiente/Cartografia-e-informazioni-territoriali/WMS" target="_blank" rel="noreferrer">Cartografia Regione Marche ↗</a></p>
      <svg ref={svg} className="gps-calibration-map" viewBox={`0 0 ${width} ${height}`} aria-label="Mappa per selezionare un riferimento"
        onClick={e => {
          const matrix = svg.current?.getScreenCTM()
          if (!matrix) return
          const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(matrix.inverse())
          if (p.x >= 0 && p.x <= width && p.y >= 0 && p.y <= height) setSelected({ x: p.x / width, y: p.y / height })
        }}>
        <g>{artwork}</g>
        {draft.map((p, i) => <circle key={i} cx={p.x * width} cy={p.y * height} r={width * .008}
          fill={p.kind === 'fit' ? '#2563eb' : '#16a34a'} stroke="white" />)}
        {selected && <circle cx={selected.x * width} cy={selected.y * height} r={width * .009} fill="#e11d48" stroke="white" />}
      </svg>
      <div className="form-stack">
        <p>{selected ? 'Punto selezionato sulla mappa.' : 'Tocca la mappa per scegliere un punto.'}</p>
        <label>Nome riferimento<input value={label} maxLength={120} onChange={e => setLabel(e.target.value)} /></label>
        <label>Latitudine WGS84<input value={lat} inputMode="decimal" onChange={e => setLat(e.target.value)} placeholder="Gradi decimali" /></label>
        <label>Longitudine WGS84<input value={lon} inputMode="decimal" onChange={e => setLon(e.target.value)} placeholder="Gradi decimali" /></label>
        <label>Uso del punto<select value={kind} onChange={e => setKind(e.target.value as 'fit' | 'check')}>
          <option value="fit">Calibrazione</option><option value="check">Verifica indipendente</option>
        </select></label>
        <button className="quiet-button" onClick={add}>Aggiungi riferimento</button>
      </div>
      <ul>{draft.map((p, i) => <li key={i}>{p.label} · {p.kind === 'fit' ? 'Calibrazione' : 'Verifica'} · {p.lat}, {p.lon} {' '}
        <button className="quiet-button" onClick={() => setDraft(draft.filter((_, n) => n !== i))}>Rimuovi</button></li>)}</ul>
      <p role="status">{result ? `Errore massimo sui punti di verifica: ${result.checkError.toFixed(1)} m.` :
        'Servono almeno 3 punti di calibrazione non allineati e 2 punti di verifica indipendenti.'}</p>
      {result && !canSave && <p>Errore superiore a {MAX_CHECK_ERROR} m. Rivedi i riferimenti.</p>}
      {notice && <p role="alert">{notice}</p>}
      <button className="primary-link" disabled={!canSave || busy} onClick={save}>Salva calibrazione</button>
    </div>
  </div>
}
