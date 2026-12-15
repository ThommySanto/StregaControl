import { useMemo, useRef, type PointerEvent } from 'react'
import { parseBaseMapSvg } from './parseSvg'
import { useMapViewport } from './useMapViewport'

interface Props {
  svg: string
  point: { x: number; y: number } | null
  onChange: (point: { x: number; y: number }) => void
}

export function MapPositionPicker({ svg, point, onChange }: Props) {
  const { width, height, artwork } = useMemo(() => parseBaseMapSvg(svg), [svg])
  const map = useMapViewport(width, height)
  const start = useRef<{ id: number; x: number; y: number } | null>(null)
  const pointers = useRef(new Set<number>())
  function down(e: PointerEvent<SVGSVGElement>) {
    pointers.current.add(e.pointerId)
    start.current = pointers.current.size === 1 ? { id: e.pointerId, x: e.clientX, y: e.clientY } : null
    map.handlePointerDown(e)
  }
  function up(e: PointerEvent<SVGSVGElement>) {
    map.handlePointerUp(e)
    pointers.current.delete(e.pointerId)
    if (start.current?.id === e.pointerId && Math.hypot(e.clientX - start.current.x, e.clientY - start.current.y) <= 6) {
      onChange(map.clientToNormalized(e.clientX, e.clientY))
    }
    start.current = null
  }
  return <div className="position-picker">
    <p className="muted">Tocca la mappa per scegliere la posizione. Trascina per spostarti e usa i controlli per lo zoom.</p>
    <div className="position-picker-map">
      <svg ref={map.svgRef} viewBox={`${map.viewBox.x} ${map.viewBox.y} ${map.viewBox.w} ${map.viewBox.h}`}
        onPointerDown={down} onPointerMove={map.handlePointerMove} onPointerUp={up}
        onPointerCancel={e => { start.current = null; pointers.current.delete(e.pointerId); map.handlePointerUp(e) }} onWheel={map.handleWheel}
        aria-label="Mappa per scegliere la posizione">
        {artwork}
        {point && <g transform={`translate(${point.x * width} ${point.y * height})`} pointerEvents="none">
          <circle r={map.viewBox.w / 65} fill="#7C3AED" stroke="white" strokeWidth={map.viewBox.w / 400} />
          <circle r={map.viewBox.w / 200} fill="white" />
        </g>}
      </svg>
      <div className="picker-controls">
        <button type="button" onClick={map.zoomIn} aria-label="Zoom avanti">+</button>
        <button type="button" onClick={map.zoomOut} aria-label="Zoom indietro">−</button>
        <button type="button" onClick={map.resetView}>Vista generale</button>
      </div>
    </div>
    <p role="status">{point ? 'Posizione selezionata sulla mappa.' : 'Nessuna posizione selezionata.'}</p>
  </div>
}
