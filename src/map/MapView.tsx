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
import { groupMaterials } from './materialGroups'
import { useGps } from './useGps'
import { CalibrationDialog } from './CalibrationDialog'
import { SurveyDetail, SurveyList } from '@/survey/SurveyPanels'

interface MapViewProps {
  baseMapId: string
  svgData: string
  zones: Zone[]
  editionLabel: string
  editionId: string
  gpsEnabled: boolean
  poi: Poi[]
  canEdit: boolean
  elementsApi: UseElementsResult
  survey?: boolean
}

export default function MapView({ baseMapId, svgData, zones, editionLabel, elementsApi, canEdit, poi, gpsEnabled, editionId, survey = false }: MapViewProps) {
  const { role, session } = useAuth()
  const gps = useGps(gpsEnabled, editionId)
  const [calibrating, setCalibrating] = useState(false)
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

  const filters = useFilters(elements, zones, survey)
  const { enableCategory, setActiveZoneId, setQuery } = filters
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
  const [viewShortcut, setViewShortcut] = useState<string | null>('all')
  const [surveyZone, setSurveyZone] = useState('')
  const [surveyListOpen, setSurveyListOpen] = useState(() => window.matchMedia('(min-width: 901px)').matches)
  const [fullDetails, setFullDetails] = useState(false)
  const [surveySaving, setSurveySaving] = useState(false)
  const [surveyMessage, setSurveyMessage] = useState('')
  const [surveyHelp, setSurveyHelp] = useState(false)
  const [online, setOnline] = useState(() => navigator.onLine)
  useEffect(() => {
    if (!survey) return
    const sync = () => setOnline(navigator.onLine)
    window.addEventListener('online', sync); window.addEventListener('offline', sync)
    return () => { window.removeEventListener('online', sync); window.removeEventListener('offline', sync) }
  }, [survey])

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
  const markerGroups = useMemo(() => groupMaterials(filters.filteredElements.filter(el =>
    el.type !== 'passacavi' || el.end_x == null || el.end_y == null), width, height, markerRadius * 2.7),
    [filters.filteredElements, markerRadius, width, height])

  // Flusso di aggiunta elemento (§17): showPicker = scelta categoria/tipo,
  // placing = in attesa di un tap sulla mappa per posizionarlo.
  const [showPicker, setShowPicker] = useState(false)
  const [placing, setPlacing] = useState<PendingPlacement | null>(null)
  const [segmentStart, setSegmentStart] = useState<{ x: number; y: number } | null>(null)
  const [segmentEdit, setSegmentEdit] = useState<MapElement | null>(null)
  const [split, setSplit] = useState<{ element: MapElement; quantity: number } | null>(null)
  const [openGroup, setOpenGroup] = useState<string[]>([])
  const placementStart = useRef<{ id: number; x: number; y: number } | null>(null)
  const placementPointers = useRef(new Set<number>())
  const [pendingZone, setPendingZone] = useState<{
    x: number; y: number; end_x?: number; end_y?: number; placement?: PendingPlacement; element?: MapElement
  } | null>(null)
  const [selected, setSelected] = useState<MapElement | null>(null)
  useEffect(() => {
    const id = params.get('elemento')
    if (!id) return
    const match = elements.find(e => e.id === id)
    if (match) {
      setViewShortcut(null)
      enableCategory(match.category); setActiveZoneId(null); setQuery('')
      setSelected(match); focusPoint(match.x, match.y); setParams({}, { replace: true })
    }
  }, [elements, params, setParams, focusPoint, enableCategory, setActiveZoneId, setQuery])
  const mayEdit = (el: MapElement) => canEdit && (role !== 'collaborator' || el.assigned_to === session?.user.id)
  const currentSelection = selected ? elements.find(el => el.id === selected.id) ?? selected : null
  function selectSurveyZone(id: string) {
    setSurveyZone(id); setActiveZoneId(id || null); setSelected(null); setFullDetails(false)
    const zone = zones.find(z => z.id === id)
    if (zone) { goToZone(zone); setViewShortcut(zone.id) }
    else { resetView(); setViewShortcut('all') }
  }
  function selectSurveyElement(el: MapElement) {
    setSurveyMessage('')
    setSelected(el); setFullDetails(false); setSurveyListOpen(false); setViewShortcut(null)
    focusPoint(el.x, el.y)
  }
  async function markSurveyReady(el: MapElement) {
    if (surveySaving || !online || !mayEdit(el)) return
    setSurveySaving(true); setSurveyMessage('')
    try {
      const saved = await updateElement(el.id, { status: 'pronto' })
      setSurveyMessage(saved ? 'Stato aggiornato a Pronto.' :
        'Salvataggio non riuscito. Verifica la connessione o ricarica per controllare eventuali modifiche.')
    } catch { setSurveyMessage('Salvataggio non riuscito. Verifica la connessione e riprova.') }
    finally { setSurveySaving(false) }
  }
  const suggestion = pendingZone ? suggestZone(baseMapId, pendingZone.x, pendingZone.y) : null
  const suggestedZone = suggestion?.kind === 'zone'
    ? zones.find(z => z.name.toLocaleLowerCase('it') === suggestion.name.toLocaleLowerCase('it'))?.id
    : undefined

  function handleMapPointerUp(e: ReactPointerEvent<SVGSVGElement>) {
    handlePointerUp(e)
    if (!placing) return
    placementPointers.current.delete(e.pointerId)
    const start = placementStart.current
    placementStart.current = null
    if (!start || start.id !== e.pointerId || Math.hypot(e.clientX - start.x, e.clientY - start.y) > 8) return
    const { x, y } = clientToNormalized(e.clientX, e.clientY)
    if (placing.type === 'passacavi') {
      if (!segmentStart) { setSegmentStart({ x, y }); return }
      if (Math.hypot((x - segmentStart.x) * width, (y - segmentStart.y) * height) < 1) {
        setNotice('Scegli un punto finale diverso.'); return
      }
      setPendingZone({ ...segmentStart, end_x: x, end_y: y, placement: placing, element: segmentEdit ?? undefined })
      setSegmentStart(null); setPlacing(null); setSegmentEdit(null); return
    }
    setPendingZone({ x, y, placement: placing })
    setPlacing(null)
  }

  async function confirmZone(zoneId: string | null, quantity: number, repeat: boolean) {
    if (!pendingZone) return false
    const { x, y, element, placement, end_x, end_y } = pendingZone
    let saved = false
    if (split) saved = await elementsApi.splitMaterial(split.element.id, split.quantity, x, y, zoneId)
    else if (element) saved = await updateElement(element.id, { x, y, zone_id: zoneId, end_x, end_y })
    else if (placement) {
      const typeDef = getTypeDef(placement.category, placement.type)
      saved = Boolean(await createElement({
        ...placement, name: typeDef?.label ?? placement.type, notes: null,
        x, y, zone_id: zoneId, quantity, end_x, end_y,
      }))
    }
    if (saved) {
      if (survey) setSurveyMessage(element ? 'Posizione aggiornata.' : 'Materiale aggiunto alla mappa.')
      if (placement) enableCategory(placement.category)
      setPendingZone(null); setSplit(null)
      if (repeat && placement && !element && !split) setPlacing(placement)
    }
    return saved
  }

  return (
    <div className={'map-screen' + (survey ? ' survey-mode' : '')}>
      {survey && <header className="survey-toolbar">
        <div className="survey-toolbar-title">
          <Link to="/mappa" className="survey-back">← Esci dal sopralluogo</Link>
          <h1>Sopralluogo</h1><p>{editionLabel}</p>
        </div>
        <label>Zona<select value={surveyZone} onChange={e => selectSurveyZone(e.target.value)}>
          <option value="">Tutta la festa</option>
          {zones.map(z => <option key={z.id} value={z.id}>{z.name}</option>)}
        </select></label>
        <button className="quiet-button" onClick={() => { setSelected(null); setFullDetails(false); setSurveyListOpen(v => !v) }}
          aria-expanded={surveyListOpen}>Materiali</button>
        <button className="quiet-button" onClick={() => setSurveyHelp(v => !v)}
          aria-expanded={surveyHelp}>Guida</button>
        <SaveStatusBadge status={elementsApi.saveStatus} />
        {!online && <p role="status" className="survey-offline">Connessione assente. I dati mostrati possono non essere aggiornati.</p>}
        {elementsApi.stale && <button className="quiet-button" onClick={() => {
          if (window.confirm('Ricaricare i materiali e chiudere la scheda aperta?')) {
            setSelected(null); setFullDetails(false); elementsApi.refresh()
          }
        }}>Aggiornamenti disponibili · Ricarica</button>}
      </header>}
      {survey && surveyMessage && <div className="survey-message" role="status">
        <span>{surveyMessage}</span>
        {surveyMessage.startsWith('Salvataggio non riuscito') && <button className="quiet-button" onClick={() => {
          if (window.confirm('Ricaricare i materiali e chiudere la scheda aperta?')) {
            setSelected(null); setFullDetails(false); setSurveyMessage(''); elementsApi.refresh()
          }
        }}>Ricarica</button>}
        <button className="quiet-button" onClick={() => setSurveyMessage('')}>Chiudi avviso</button>
      </div>}
      {!survey && <header className="map-toolbar">
        <div>
          <Link to="/" className="block text-xs text-gray-400 hover:underline">
            ← Dashboard
          </Link>
          <h1 className="text-sm font-semibold">{editionLabel}</h1>
          <Link to="/sopralluogo" className="survey-map-link">Avvia sopralluogo</Link>
        </div>

        <div className="map-search-wrap">
          <SearchBar query={filters.query} onChange={filters.setQuery} />
          {filters.query.trim() && <div className="map-search-results" aria-label="Risultati ricerca">
            {filters.filteredElements.length ? filters.filteredElements.slice(0, 8).map(el =>
              <button key={el.id} onClick={() => { setViewShortcut(null); setSelected(el); focusPoint(el.x, el.y); filters.setQuery('') }}>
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
          {gpsEnabled && <div className="gps-controls">
            <button className="map-view-shortcut" disabled={!gps.ready || gps.loading}
              onClick={() => gps.active ? gps.stop() : gps.start()}>
              {gps.active ? 'Disattiva GPS' : 'La mia posizione'}
            </button>
            {gps.mapped && <button className="map-view-shortcut"
              onClick={() => focusPoint(gps.mapped!.x, gps.mapped!.y)}>Centra su di me</button>}
            {role === 'admin' && <button className="map-view-shortcut" onClick={() => setCalibrating(true)}>Calibra GPS</button>}
            <span role="status">{gps.loading ? 'Caricamento calibrazione…' :
              !gps.ready ? 'GPS da calibrare' : gps.message ||
              (gps.position ? !gps.mapped ? 'Fuori dall’area calibrata' : 'Precisione stimata ± ' + Math.round(gps.position.accuracy) + ' m' : '')}</span>
          </div>}
          <button
            onClick={() => setShowFilters(true)}
            className="map-filter-toggle"
          >
            Filtri
          </button>
          {/* Preset di vista (§9, §51): spostano la vista, non filtrano il contenuto */}
          <div className="map-view-shortcuts" role="group" aria-label="Inquadra una zona">
            <button
              onClick={() => { resetView(); setViewShortcut('all') }}
              aria-pressed={viewShortcut === 'all'}
              className="map-view-shortcut"
            >
              Tutta la festa
            </button>
            {zones.map((zone) => (
              <button
                key={zone.id}
                onClick={() => { goToZone(zone); setViewShortcut(zone.id) }}
                aria-pressed={viewShortcut === zone.id}
                className="map-view-shortcut"
              >
                {zone.name}
              </button>
            ))}
          </div>
        </div>
      </header>}

      <div className="relative flex flex-1 overflow-hidden">
        {/* Sidebar filtri: sempre visibile da tablet in su (§32); su mobile
            e' un pannello a comparsa (§33), aperto dal pulsante "Filtri". */}
        {!survey && filtersVisible && <aside className="map-filters">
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
              setViewShortcut(null)
              if (placing) {
                placementPointers.current.add(e.pointerId)
                placementStart.current = placementPointers.current.size === 1
                  ? { id: e.pointerId, x: e.clientX, y: e.clientY } : null
              }
              handlePointerDown(e)
            }}
            onPointerMove={handlePointerMove}
            onPointerUp={handleMapPointerUp}
            onPointerCancel={e => { placementStart.current = null; placementPointers.current.delete(e.pointerId); handlePointerUp(e) }}
            onWheel={e => { setViewShortcut(null); handleWheel(e) }}
          >
            {/* Livello 0: base cartografica fissa (§7, §39) */}
            <g>{artwork}</g>
            {gps.mapped && gps.position && gps.calibration && <g pointerEvents="none" aria-label="Posizione stimata">
              <g transform={`translate(${gps.mapped.x * width} ${gps.mapped.y * height}) matrix(${gps.mapped.dxEast * width} ${gps.mapped.dyEast * height} ${gps.mapped.dxNorth * width} ${gps.mapped.dyNorth * height} 0 0)`}>
                <circle r={Math.min(1000, gps.position.accuracy + gps.calibration.checkError)} fill="#2563eb" fillOpacity=".18" />
              </g>
              <circle cx={gps.mapped.x * width} cy={gps.mapped.y * height} r={markerRadius * .8} fill="#2563eb" stroke="white" strokeWidth={markerRadius * .2} />
            </g>}
            <g pointerEvents={placing ? 'none' : undefined}>
            {filters.filteredElements.filter(el => el.type === 'passacavi' && el.end_x != null && el.end_y != null)
              .map(el => <g key={'segment-' + el.id} role="button" tabIndex={0} aria-label={'Passacavi ' + el.name}
                onPointerDown={e => e.stopPropagation()} onPointerUp={e => {
                  e.stopPropagation(); if (survey) selectSurveyElement(el); else setSelected(el)
                }}
                onKeyDown={e => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault(); if (survey) selectSurveyElement(el); else setSelected(el)
                  }
                }}>
                <line x1={el.x * width} y1={el.y * height} x2={el.end_x! * width} y2={el.end_y! * height}
                  stroke="#292524" strokeWidth={markerRadius * .5} strokeLinecap="round" />
                <line x1={el.x * width} y1={el.y * height} x2={el.end_x! * width} y2={el.end_y! * height}
                  stroke="#f59e0b" strokeWidth={markerRadius * .28} strokeLinecap="round" strokeDasharray={markerRadius * .55} />
                <line x1={el.x * width} y1={el.y * height} x2={el.end_x! * width} y2={el.end_y! * height}
                  stroke="transparent" strokeWidth={markerRadius * 1.6} />
              </g>)}
            </g>
            {segmentStart && <circle cx={segmentStart.x * width} cy={segmentStart.y * height}
              r={markerRadius * .6} fill="#f59e0b" stroke="white" pointerEvents="none" />}
            {pendingZone?.end_x != null && pendingZone.end_y != null &&
              <line x1={pendingZone.x * width} y1={pendingZone.y * height}
                x2={pendingZone.end_x * width} y2={pendingZone.end_y * height}
                stroke="#f59e0b" strokeWidth={markerRadius * .5} strokeDasharray={markerRadius * .6}
                pointerEvents="none" />}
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
            <g pointerEvents={placing ? 'none' : undefined}>
            {markerGroups.map((group) => {
              if (group.length > 1) {
                const x = group.reduce((sum, el) => sum + el.x, 0) / group.length
                const y = group.reduce((sum, el) => sum + el.y, 0) / group.length
                const open = () => setOpenGroup(group.map(e => e.id))
                return <g key={'group-' + group[0].id} transform={`translate(${x * width} ${y * height})`}
                  role="button" tabIndex={0} aria-label={`Apri gruppo di ${group.length} elementi`}
                  onPointerDown={e => e.stopPropagation()} onPointerUp={e => { e.stopPropagation(); open() }}
                  onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open() } }}>
                  <circle r={markerRadius * 1.2} fill="#242638" stroke="white" strokeWidth={markerRadius * 0.15} />
                  <text textAnchor="middle" dominantBaseline="central" fontSize={markerRadius * .8} fill="white">{group.length}▤</text>
                </g>
              }
              const el = group[0]
              return <ElementMarker
                key={el.id}
                element={el}
                selected={selected?.id === el.id}
                canEdit={!survey && mayEdit(el)}
                mapWidth={width}
                mapHeight={height}
                radius={markerRadius}
                clientToNormalized={clientToNormalized}
                onOpen={el => { if (survey) selectSurveyElement(el); else setSelected(el) }}
                onMoved={(id, x, y) => {
                  const element = elements.find(el => el.id === id)
                  if (element) setPendingZone({ x, y, element })
                }}
              />
            })}
            </g>
          </svg>

          {!survey && <div className="map-controls">
            <button className="map-desktop-control" onClick={() => setFiltersVisible(v => !v)}>
              {filtersVisible ? 'Nascondi filtri' : 'Mostra filtri'}
            </button>
            <button onClick={toggleFullscreen}>
              {fullscreen ? 'Esci da schermo intero' : 'Schermo intero'}
            </button>
            <span>Zoom {Math.round(100 / zoomRatio)}%</span>
          </div>}
          {survey && <button className="survey-overview" onClick={() => selectSurveyZone('')}>
            Vista generale
          </button>}

          {survey && surveyListOpen && !selected && !placing && <SurveyList
            elements={elements} zones={zones} zoneId={surveyZone}
            onSelect={selectSurveyElement} onClose={() => setSurveyListOpen(false)} />}
          {survey && surveyHelp && <section className="survey-help" aria-label="Guida al sopralluogo">
            <div className="survey-panel-heading"><h2>Come usare il sopralluogo</h2>
              <button className="quiet-button" onClick={() => setSurveyHelp(false)}>Chiudi guida</button></div>
            <ol>
              <li>Scegli una zona per inquadrare i materiali.</li>
              <li>Tocca un simbolo o apri Materiali per cercarlo.</li>
              <li>Apri la scheda per leggere note e stato. Se puoi modificarlo, segna come pronto.</li>
              <li>Per aggiungere materiale scegli Aggiungi, poi tocca la posizione e conferma.</li>
            </ol>
          </section>}
          {survey && !placing && !selected && !surveyListOpen && <p className="survey-map-hint">
            Tocca un materiale sulla mappa per consultarne i dettagli.
          </p>}
          <div className="map-zoom-controls">
            <button
              onClick={zoomIn}
              aria-label="Zoom avanti"
              className="map-zoom-button"
            >
              +
            </button>
            <div className="border-t border-gray-200" />
            <button
              onClick={zoomOut}
              aria-label="Zoom indietro"
              className="map-zoom-button"
            >
              –
            </button>
          </div>

          {/* Pulsante "+ Aggiungi", sempre raggiungibile col pollice su mobile (§33) */}
          {canEdit && !placing && (!survey || online) && (
            <button
              onClick={() => { if (survey) setSurveyListOpen(false); setShowPicker(true) }}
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
      {gpsEnabled && calibrating && role === 'admin' && <CalibrationDialog editionId={editionId} svgData={svgData}
        points={gps.points} onSaved={gps.setPoints} onClose={() => setCalibrating(false)} />}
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
          onCancelPlacing={() => { setPlacing(null); setSegmentStart(null); setSegmentEdit(null); setSplit(null) }}
        />
      )}
      {placing?.type === 'passacavi' && segmentStart && <div className="segment-instruction" role="status">Tocca il punto finale del passacavi.</div>}

      {openGroup.length > 0 && <div className="material-group-list" role="dialog" aria-label="Elementi vicini">
        <div className="element-picker-head"><strong>Elementi vicini</strong>
          <button className="quiet-button" onClick={() => setOpenGroup([])}>Chiudi</button></div>
        {elements.filter(e => openGroup.includes(e.id)).map(e => <button key={e.id} className="quiet-button"
          onClick={() => {
            if (survey) selectSurveyElement(e)
            else { setSelected(e); focusPoint(e.x, e.y, 6) }
            setOpenGroup([])
          }}>
          {e.name} · ×{e.quantity ?? 1}
        </button>)}
      </div>}

      {pendingZone && <ZonePlacementDialog
        name={pendingZone.element?.name ?? getTypeDef(pendingZone.placement!.category, pendingZone.placement!.type)?.label ?? 'Elemento'}
        zones={zones} initialZoneId={suggestedZone ?? null}
        suggestion={suggestion?.kind ?? 'unsupported'} quantityEnabled={Boolean(pendingZone.placement && !split && !pendingZone.element)}
        onCancel={() => { setPendingZone(null); setSplit(null) }} onConfirm={confirmZone} />}

      {survey && currentSelection && !fullDetails && <SurveyDetail element={currentSelection}
        zoneName={zones.find(z => z.id === currentSelection.zone_id)?.name ?? 'Fuori zona'}
        mayEdit={online && mayEdit(currentSelection)} saving={surveySaving}
        onClose={() => setSelected(null)} onDetails={() => setFullDetails(true)}
        onReady={() => { void markSurveyReady(currentSelection) }} />}
      {selected && (!survey || fullDetails) && (
        <ElementDetailsPanel
          key={selected.id}
          canEdit={mayEdit(elements.find(e => e.id === selected.id) ?? selected)}
          element={elements.find((e) => e.id === selected.id) ?? selected}
          zones={zones}
          candidates={elements.filter(mayEdit)}
          onSplit={quantity => {
            setSplit({ element: selected, quantity }); setPlacing({ category: selected.category, type: selected.type }); setSelected(null)
          }}
          onMerge={source => elementsApi.mergeMaterial(selected.id, source)}
          onRepositionSegment={() => {
            setSegmentEdit(selected); setPlacing({ category: selected.category, type: selected.type }); setSelected(null)
          }}
          onClose={() => { setSelected(null); setFullDetails(false) }}
          onSave={async (id, patch) => {
            const saved = await updateElement(id, patch)
            if (survey) setSurveyMessage(saved ? 'Scheda aggiornata.' :
              'Salvataggio non riuscito. Verifica la connessione o ricarica per controllare eventuali modifiche.')
            return saved
          }}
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
