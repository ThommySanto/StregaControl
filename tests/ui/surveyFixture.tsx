import { useState } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import MapView from '../../src/map/MapView'
import type { UseElementsResult } from '../../src/elements/useElements'
import type { MapElement, Zone } from '../../src/types'
import { FixtureAuth } from './fixtureAuth'
import '../../src/index.css'
import '../../src/workspace.css'

type Role = 'admin' | 'organizer' | 'collaborator' | 'viewer'
const zones: Zone[] = [
  { id: 'a', edition_id: 'test', name: 'Roccolo', center_x: .3, center_y: .5, zoom_level: 3 },
  { id: 'b', edition_id: 'test', name: 'Piazza', center_x: .7, center_y: .5, zoom_level: 3 },
]
const initial: MapElement[] = [
  { id: '1', edition_id: 'test', zone_id: 'a', category: 'audio', type: 'cassa', name: 'Cassa',
    x: .3, y: .5, quantity: 2, status: 'pianificato', assigned_to: 'fixture-user',
    notes: 'Nota di prova', created_at: '', updated_at: '' },
  { id: '2', edition_id: 'test', zone_id: 'b', category: 'luci', type: 'barra_led', name: 'Barra LED',
    x: .7, y: .5, quantity: 1, status: 'pronto', assigned_to: 'other-user',
    notes: null, created_at: '', updated_at: '' },
]
const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 540 320"><rect width="540" height="320" fill="#e5ddd0"/><path d="M0 160 H540" stroke="#fff" stroke-width="24"/></svg>'
function Fixture() {
  const [role, setRole] = useState<Role>('admin')
  const [elements, setElements] = useState(initial)
  const [fail, setFail] = useState(false)
  const api = {
    elements, loading: false, loadError: null, stale: false, saveStatus: 'idle',
    refresh() { setElements(initial) },
    async updateElement(id: string, patch: Partial<MapElement>) {
      if (fail) { setFail(false); return false }
      setElements(rows => rows.map(row => row.id === id ? { ...row, ...patch } : row)); return true
    },
    async createElement(input: Partial<MapElement>) {
      const row = { ...initial[0], ...input, id: crypto.randomUUID() } as MapElement
      setElements(rows => [...rows, row]); return row
    },
  } as unknown as UseElementsResult
  return <FixtureAuth role={role}><BrowserRouter>
    <div style={{ display: 'flex', gap: 8, padding: 8, background: '#30254c', flexWrap: 'wrap' }}>
      <label>Ruolo di prova <select value={role} onChange={e => setRole(e.target.value as Role)}>
        {(['admin','organizer','collaborator','viewer'] as const).map(r => <option key={r}>{r}</option>)}
      </select></label>
      <button onClick={() => setFail(true)}>{fail ? 'Errore simulato attivo' : 'Simula errore salvataggio'}</button>
    </div>
    <div style={{ height: 'calc(100dvh - 60px)' }}>
      <MapView baseMapId="fixture" svgData={svg} zones={zones} poi={[]} editionId="test"
        editionLabel="Edizione di prova" gpsEnabled={false} survey
        canEdit={role !== 'viewer'} elementsApi={api} />
    </div>
  </BrowserRouter></FixtureAuth>
}
createRoot(document.getElementById('root')!).render(<Fixture />)
