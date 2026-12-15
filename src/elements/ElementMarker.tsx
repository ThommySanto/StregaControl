import { useRef, useState } from 'react'
import type { PointerEvent as ReactPointerEvent } from 'react'
import type { MapElement } from '@/types'
import { getCategoryDef } from './catalog'
import { TypeIcon } from './icons'

interface ElementMarkerProps {
  selected: boolean
  canEdit: boolean
  element: MapElement
  mapWidth: number
  mapHeight: number
  radius: number // raggio in unita' mappa, gia' calcolato in base allo zoom corrente
  clientToNormalized: (clientX: number, clientY: number) => { x: number; y: number }
  onOpen: (element: MapElement) => void
  onMoved: (id: string, x: number, y: number) => void
}

const DRAG_THRESHOLD_PX = 6

export function ElementMarker({
  element,
  canEdit,
  selected,
  mapWidth,
  mapHeight,
  radius,
  clientToNormalized,
  onOpen,
  onMoved,
}: ElementMarkerProps) {
  const categoryDef = getCategoryDef(element.category)

  const [dragPos, setDragPos] = useState<{ x: number; y: number } | null>(null)
  const dragging = useRef(false)
  const startClient = useRef({ x: 0, y: 0 })
  const moved = useRef(false)

  const pos = dragPos ?? { x: element.x, y: element.y }

  function handlePointerDown(e: ReactPointerEvent<SVGGElement>) {
    e.stopPropagation() // non far partire il pan della mappa sottostante
    e.preventDefault()
    e.currentTarget.setPointerCapture(e.pointerId)
    dragging.current = true
    moved.current = false
    startClient.current = { x: e.clientX, y: e.clientY }
  }

  function handlePointerMove(e: ReactPointerEvent<SVGGElement>) {
    e.preventDefault()
    if (!dragging.current || !canEdit || element.type === 'passacavi') return
    e.stopPropagation()
    const dx = e.clientX - startClient.current.x
    const dy = e.clientY - startClient.current.y
    if (!moved.current && Math.hypot(dx, dy) > DRAG_THRESHOLD_PX) {
      moved.current = true
    }
    if (moved.current) {
      setDragPos(clientToNormalized(e.clientX, e.clientY))
    }
  }

  function handlePointerUp(e: ReactPointerEvent<SVGGElement>) {
    e.preventDefault()
    e.stopPropagation()
    dragging.current = false
    if (moved.current) {
      const final = clientToNormalized(e.clientX, e.clientY)
      setDragPos(null)
      onMoved(element.id, final.x, final.y)
    } else {
      onOpen(element)
    }
  }

  return (
    <g
      transform={`translate(${pos.x * mapWidth}, ${pos.y * mapHeight})`}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={(e) => {
        e.stopPropagation()
        dragging.current = false
        moved.current = false
        setDragPos(null)
      }}
      role="button"
      tabIndex={0}
      aria-label={element.name + ((element.quantity ?? 1) > 1 ? ' ×' + element.quantity : '')}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onOpen(element) } }}
      className="cursor-grab active:cursor-grabbing"
      style={{ touchAction: 'none' }}
    >
      <title>{element.name}</title>
      <circle r={radius} fill={categoryDef.dot} stroke={selected ? '#11121B' : 'white'} strokeWidth={radius * (selected ? 0.25 : 0.12)} />
      <circle cx={radius * 0.75} cy={-radius * 0.75} r={radius * 0.22}
        fill={element.status === 'pronto' || element.status === 'completato' ? '#16A34A' :
          element.status === 'annullato' ? '#DC2626' : '#F3F4F6'} stroke="#242638" strokeWidth={radius * 0.08} />
      <TypeIcon type={element.type} category={element.category} size={radius * 1.8} color="white" />
      {(element.quantity ?? 1) > 1 && <g pointerEvents="none" transform={`translate(${radius * .72} ${radius * .85})`}>
        <rect x={-radius * .7} y={-radius * .38} width={radius * 1.4} height={radius * .76}
          rx={radius * .3} fill="#11121b" stroke="white" strokeWidth={radius * .08} />
        <text textAnchor="middle" dominantBaseline="central" fontSize={radius * .55} fill="white" fontWeight="bold">×{element.quantity}</text>
      </g>}
    </g>
  )
}
