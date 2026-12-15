import { useAuth } from '@/auth/AuthContext'
import { useSearchParams } from 'react-router-dom'
import { useEffect, useRef } from 'react'
import { useMemo, useState } from 'react'
import type { PointerEvent as ReactPointerEvent } from 'react'
import { Link } from 'react-router-dom'
import type { MapElement, Zone, Poi } from '@/types'
import { parseBaseMapSvg } from './parseSvg'
import { useMapViewport } from './useMapViewport'
import type { UseElementsResult } from '@/elements/useElements'
import { AddElementSheet, type PendingPlacement } from '@/elements/AddElementSheet'
import { ElementMarker } from '@/elements/ElementMarker'
import { ElementDetailsPanel } from '@/elements/ElementDetailsPanel'
import { SaveStatusBadge } from '@/ui/SaveStatusBadge'
import { getTypeDef } from '@/elements/catalog'
import { useFilters } from '@/filters/useFilters'
import { FilterPanel } from '@/filters/FilterPanel'
import { SearchBar } from '@/search/SearchBar'
import { ZonePlacementDialog } from './ZonePlacementDialog'
import { POLVERIGI_MAP_ID, ZONE_SHAPES } from './zoneShapes'
import { suggestZone } from './zoneGeometry'

interface MapViewProps {
  baseMapId: string
  svgData: string
  zones: Zone[]
  editionLabel: string
  editionId: string
  poi: Poi[]
  canEdit: boolean
  elementsApi: UseElementsResult
}

export default function MapView({ baseMapId, svgData, zones, editionLabel, elementsApi, canEdit, poi }: MapViewProps) {
  const { role, session } = useAuth()
  const [params, setParams] = useSearchParams()
  const { width, height, artwork } = useMemo(() => parseBaseMapSvg(svgData), [svgData])

  const {
    viewBox,
    svgRef,
    handlePointerDown,
    handlePointerMove,
    handlePointerUp,
    handleWheel,
    goToZone,
    focusPoint,
    resetView,
    zoomIn,
    zoomOut,
    clientToNormalized,
  } = useMapViewport(width, height)

  const { elements, saveStatus, createElement, updateElement, deleteElement, duplicateElement } =
    elementsApi

  const filters = useFilters(elements, zones)
  const mapContainer = useRef<HTMLDivElement>(null)
  const [fullscreen, setFullscreen] = useState(false)
  const [notice, setNotice] = useState('')
  const [filtersVisible, setFiltersVisible] = useState(true)
  useEffect(() => {
    const sync = () => setFullscreen(document.fullscreenElement === mapContainer.current)
    document.addEventListener('fullscreenchange', sync)
    return () => document.removeEventListener('fullscreenchange', sync)
  }, [])
  async function toggleFullscreen() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen()
      else if (mapContainer.current?.requestFullscreen) await mapContainer.current.requestFullscreen()
      else setNotice('Schermo intero non disponibile su questo dispositivo.')
    } catch { setNotice('Schermo intero non disponibile su questo dispositivo.') }
  }
  const [showPoi, setShowPoi] = useState(true)
  const [showBoundaries, setShowBoundaries] = useState(false)
  const [showFilters, setShowFilters] = useState(false)

  // Dimensione dinamica dei marker (richiesta esplicita): restano leggibili
  // a schermo a qualunque livello di zoom, ma si ingrandiscono un po'
  // quando zoomi (piu' spazio per posizionare con precisione elementi
  // vicini) e si rimpiccioliscono in vista generale (per non sovrapporsi
  // quando ce ne sono molti, §10, §52). Il raggio e' calcolato in unita'
  // mappa a partire da una dimensione-schermo target in pixel, cosi' resta
  // costante in pixel indipendentemente da quanto e' grande la mappa SVG.
  const containerWidthPx = svgRef.current?.getBoundingClientRect().width || width
  const zoomRatio = viewBox.w / width // 1 = vista generale, 1/12 = massimo zoom
  const MIN_MARKER_PX = 11
  const MAX_MARKER_PX = 20
  const targetScreenPx = MAX_MARKER_PX - (MAX_MARKER_PX - MIN_MARKER_PX) * zoomRatio
  const markerRadius = (targetScreenPx * viewBox.w) / containerWidthPx
  const markerGroups = useMemo(() => {
    const cells = new Map<string, MapElement[]>()
    const cell = markerRadius * 3
    for (const el of filters.filteredElements) {
      const key = Math.floor(el.x * width / cell) + ':' + Math.floor(el.y * height / cell)
      const group = cells.get(key) ?? []
      group.push(el); cells.set(key, group)
    }
    return Array.from(cells.values()).flatMap(group => zoomRatio < 0.12 ? group.map(el => [el]) : [group])
  }, [filters.filteredElements, markerRadius, width, height, zoomRatio])

  // Flusso di aggiunta elemento (§17): showPicker = scelta categoria/tipo,
  // placing = in attesa di un tap sulla mappa per posizionarlo.
  const [showPicker, setShowPicker] = useState(false)
  const [placing, setPlacing] = useState<PendingPlacement | null>(null)
  const placementStart = useRef<{ x: number; y: number } | null>(null)
  const [pendingZone, setPendingZone] = useState<{
    x: number; y: number; placement?: PendingPlacement; element?: MapElement
  } | null>(null)
  const [selected, setSelected] = useState<MapElement | null>(null)
  useEffect(() => {
    const id = params.get('elemento')
    if (!id) return
    const match = elements.find(e => e.id === id)
    if (match) { setSelected(match); focusPoint(match.x, match.y); setParams({}, { replace: true }) }
  }, [elements, params, setParams, focusPoint])
  const mayEdit = (el: MapElement) => canEdit && (role !== 'collaborator' || el.assigned_to === session?.user.id)
  const suggestion = pendingZone ? suggestZone(baseMapId, pendingZone.x, pendingZone.y) : null
  const suggestedZone = suggestion?.kind === 'zone'
    ? zones.find(z => z.name.toLocaleLowerCase('it') === suggestion.name.toLocaleLowerCase('it'))?.id
    : undefined

  function handleMapPointerUp(e: ReactPointerEvent<SVGSVGElement>) {
    handlePointerUp(e)
    if (!placing) return
    const start = placementStart.current
    placementStart.current = null
    if (!start || Math.hypot(e.clientX - start.x, e.clientY - start.y) > 8) return
    const { x, y } = clientToNormalized(e.clientX, e.clientY)
    setPendingZone({ x, y, placement: placing })
    setPlacing(null)
  }

  async function confirmZone(zoneId: string | null) {
    if (!pendingZone) return false
    const { x, y, element, placement } = pendingZone
    let saved = false
    if (element) saved = await updateElement(element.id, { x, y, zone_id: zoneId })
    else if (placement) {
      const typeDef = getTypeDef(placement.category, placement.type)
      saved = Boolean(await createElement({
        ...placement, name: typeDef?.label ?? placement.type, notes: null,
        x, y, zone_id: zoneId, quantity: null,
      }))
    }
    if (saved) setPendingZone(null)
    return saved
  }

  return (
    <div className="map-screen">
      <header className="map-toolbar">
        <div>
          <Link to="/" className="block text-xs text-gray-400 hover:underline">
            ← Dashboard
          </Link>
          <h1 className="text-sm font-semibold">{editionLabel}</h1>
        </div>

        <div className="map-search-wrap">
          <SearchBar query={filters.query} onChange={filters.setQuery} />
          {filters.query.trim() && <div className="map-search-results" aria-label="Risultati ricerca">
            {filters.filteredElements.length ? filters.filteredElements.slice(0, 8).map(el =>
              <button key={el.id} onClick={() => { setSelected(el); focusPoint(el.x, el.y); filters.setQuery('') }}>
                {el.name} <small>{el.category}</small>
              </button>) : <p>Nessun elemento trovato</p>}
          </div>}
        </div>

        <div className="flex items-center gap-2">
          {elementsApi.stale && <button className="rounded bg-amber-100 px-2 py-1 text-xs" onClick={() => {
            if (window.confirm('Ricaricare gli elementi? Le modifiche non salvate saranno chiuse.')) {
              setSelected(null); elementsApi.refresh()
            }
          }}>Nuove modifiche · Ricarica</button>}
          <label className="flex items-center gap-1 text-xs"><input type="checkbox" checked={showPoi}
            onChange={e => setShowPoi(e.target.checked)} /> POI</label>
          {baseMapId === POLVERIGI_MAP_ID && <label className="flex items-center gap-1 text-xs">
            <input type="checkbox" checked={showBoundaries} onChange={e => setShowBoundaries(e.target.checked)} /> Confini
          </label>}
          <SaveStatusBadge status={saveStatus} />
          <button
            onClick={() => setShowFilters(true)}
            className="map-filter-toggle"
          >
            Filtri
          </button>
          {/* Preset di vista (§9, §51): spostano la vista, non filtrano il contenuto */}
          <div className="flex gap-1 overflow-x-auto">
            <button
              onClick={resetView}
              className="whitespace-nowrap rounded-full border border-gray-300 px-3 py-1 text-xs font-medium hover:bg-gray-50"
            >
              Tutta la festa
            </button>
            {zones.map((zone) => (
              <button
                key={zone.id}
                onClick={() => goToZone(zone)}
                className="whitespace-nowrap rounded-full border border-gray-300 px-3 py-1 text-xs font-medium hover:bg-gray-50"
              >
                {zone.name}
              </button>
            ))}
          </div>
        </div>
      </header>

      <div className="relative flex flex-1 overflow-hidden">
        {/* Sidebar filtri: sempre visibile da tablet in su (§32); su mobile
            e' un pannello a comparsa (§33), aperto dal pulsante "Filtri". */}
        {filtersVisible && <aside className="map-filters">
          <FilterPanel zones={zones} filters={filters} />
        </aside>}

        <div
          ref={mapContainer}
          className="relative flex-1 touch-none overflow-hidden bg-gray-100"
          style={{
            touchAction: 'none',
            overscrollBehavior: 'contain',
            userSelect: 'none',
            WebkitUserSelect: 'none',
          }}
        >
          <svg
            ref={svgRef}
            viewBox={`${viewBox.x} ${viewBox.y} ${viewBox.w} ${viewBox.h}`}
            className={`h-full w-full select-none ${placing ? 'cursor-crosshair' : ''}`}
            style={{
              touchAction: 'none',
              userSelect: 'none',
              WebkitUserSelect: 'none',
            }}
            onPointerDown={e => {
              if (placing) placementStart.current = { x: e.clientX, y: e.clientY }
              handlePointerDown(e)
            }}
            onPointerMove={handlePointerMove}
            onPointerUp={handleMapPointerUp}
            onPointerCancel={e => { placementStart.current = null; handlePointerUp(e) }}
            onWheel={handleWheel}
          >
            {/* Livello 0: base cartografica fissa (§7, §39) */}
            <g>{artwork}</g>
            {showBoundaries && baseMapId === POLVERIGI_MAP_ID && <g pointerEvents="none" aria-hidden="true">
              {Object.entries(ZONE_SHAPES).map(([name, points]) => {
                const color = ({ Borgo: '#2563eb', Roccolo: '#7c3aed', Piazza: '#ca8a04' } as Record<string, string>)[name]
                return <polygon key={name} points={points.map(([x, y]) => `${x * width},${y * height}`).join(' ')}
                  fill={color} fillOpacity={0.12} stroke={color} strokeWidth={markerRadius * 0.18}
                  strokeLinejoin="round" />
              })}
            </g>}

            {/* Livelli 3-6: allestimento / elettrico / audio / luci, filtrati
                per categoria/zona/ricerca (§21-24, §39) */}
            {showPoi && poi.map(p => <g key={p.id} transform={`translate(${p.x * width}, ${p.y * height})`}>
              <circle r={markerRadius} fill="#0F766E" stroke="white" strokeWidth={markerRadius * 0.15} />
              <text textAnchor="middle" dominantBaseline="central" fontSize={markerRadius} fill="white">P</text>
              <title>{p.name}{p.opening_hours ? ' · ' + p.opening_hours : ''}</title>
            </g>)}
            {markerGroups.map((group) => {
              if (group.length > 1) {
                const x = group.reduce((sum, el) => sum + el.x, 0) / group.length
                const y = group.reduce((sum, el) => sum + el.y, 0) / group.length
                const open = () => focusPoint(x, y, Math.min(12, 2 / zoomRatio))
                return <g key={'group-' + group[0].id} transform={`translate(${x * width} ${y * height})`}
                  role="button" tabIndex={0} aria-label={`Apri gruppo di ${group.length} elementi`}
                  onPointerDown={e => e.stopPropagation()} onPointerUp={e => { e.stopPropagation(); open() }}
                  onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open() } }}>
                  <circle r={markerRadius * 1.2} fill="#242638" stroke="white" strokeWidth={markerRadius * 0.15} />
                  <text textAnchor="middle" dominantBaseline="central" fontSize={markerRadius} fill="white">{group.length}</text>
                </g>
              }
              const el = group[0]
              return <ElementMarker
                key={el.id}
                element={el}
                selected={selected?.id === el.id}
                canEdit={mayEdit(el)}
                mapWidth={width}
                mapHeight={height}
                radius={markerRadius}
                clientToNormalized={clientToNormalized}
                onOpen={setSelected}
                onMoved={(id, x, y) => {
                  const element = elements.find(el => el.id === id)
                  if (element) setPendingZone({ x, y, element })
                }}
              />
            })}
          </svg>

          <div className="map-controls">
            <button className="map-desktop-control" onClick={() => setFiltersVisible(v => !v)}>
              {filtersVisible ? 'Nascondi filtri' : 'Mostra filtri'}
            </button>
            <button onClick={toggleFullscreen}>
              {fullscreen ? 'Esci da schermo intero' : 'Schermo intero'}
            </button>
            <span>Zoom {Math.round(100 / zoomRatio)}%</span>
          </div>
          <div className="absolute bottom-4 right-4 flex flex-col overflow-hidden rounded-lg border border-gray-300 bg-white shadow-sm">
            <button
              onClick={zoomIn}
              aria-label="Zoom avanti"
              className="px-3 py-2 text-lg leading-none hover:bg-gray-50"
            >
              +
            </button>
            <div className="border-t border-gray-200" />
            <button
              onClick={zoomOut}
              aria-label="Zoom indietro"
              className="px-3 py-2 text-lg leading-none hover:bg-gray-50"
            >
              –
            </button>
          </div>

          {/* Pulsante "+ Aggiungi", sempre raggiungibile col pollice su mobile (§33) */}
          {canEdit && !placing && (
            <button
              onClick={() => setShowPicker(true)}
              className="absolute bottom-4 left-4 rounded-full bg-slate-800 px-4 py-3 text-sm font-semibold text-white shadow-lg hover:bg-slate-900"
            >
              + Aggiungi
            </button>
          )}
        </div>
      </div>

      {notice && <div role="status" className="fixed bottom-4 right-4 z-40 rounded bg-slate-800 p-3 text-white">
        {notice} <button className="underline" onClick={() => setNotice('')}>Chiudi</button>
      </div>}
      {showFilters && (
        <div className="map-filter-overlay" onClick={() => setShowFilters(false)}>
          <div
            className="map-filter-sheet"
            onClick={(e) => e.stopPropagation()}
          >
            <FilterPanel zones={zones} filters={filters} onClose={() => setShowFilters(false)} />
          </div>
        </div>
      )}

      {(showPicker || placing) && (
        <AddElementSheet
          placing={placing}
          onPick={(p) => {
            setPlacing(p)
            setShowPicker(false)
          }}
          onCancel={() => setShowPicker(false)}
          onCancelPlacing={() => setPlacing(null)}
        />
      )}

      {pendingZone && <ZonePlacementDialog
        name={pendingZone.element?.name ?? getTypeDef(pendingZone.placement!.category, pendingZone.placement!.type)?.label ?? 'Elemento'}
        zones={zones} initialZoneId={suggestedZone ?? null}
        suggestion={suggestion?.kind ?? 'unsupported'}
        onCancel={() => setPendingZone(null)} onConfirm={confirmZone} />}

      {selected && (
        <ElementDetailsPanel
          key={selected.id}
          canEdit={mayEdit(elements.find(e => e.id === selected.id) ?? selected)}
          element={elements.find((e) => e.id === selected.id) ?? selected}
          zones={zones}
          onClose={() => setSelected(null)}
          onSave={(id, patch) => updateElement(id, patch)}
          onDelete={async (id) => {
            if (await deleteElement(id)) setSelected(null)
          }}
          onDuplicate={(id) => {
            duplicateElement(id)
            setSelected(null)
          }}
        />
      )}
    </div>
  )
}
