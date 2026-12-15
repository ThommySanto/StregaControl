import test from 'node:test'
import assert from 'node:assert/strict'
import { calibrate, toMapPosition } from '../src/map/georeference.ts'

// Synthetic affine map, used only in automated tests.
const point = (x, y, kind) => ({ x, y, kind, label: 'test',
  lat: 43.5 - y * .002, lon: 13.3 + x * .003 })
const points = [
  point(.1,.1,'fit'), point(.9,.1,'fit'), point(.9,.9,'fit'), point(.1,.9,'fit'),
  point(.3,.4,'check'), point(.7,.6,'check'),
]
test('calibra e converte coordinate nel territorio verificato', () => {
  const c = calibrate(points)
  assert.ok(c)
  assert.ok(c.checkError < .001)
  const p = point(.45,.55,'check')
  const mapped = toMapPosition(c, p.lat, p.lon)
  assert.ok(mapped && Math.abs(mapped.x - .45) < 1e-8 && Math.abs(mapped.y - .55) < 1e-8)
  const outside = point(.01,.5,'check')
  assert.equal(toMapPosition(c, outside.lat, outside.lon), null)
  assert.equal(toMapPosition(c, NaN, 0), null)
})
test('rifiuta punti duplicati, allineati e verifiche esterne', () => {
  assert.equal(calibrate([...points, points[0]]), null)
  assert.equal(calibrate([point(.1,.1,'fit'), point(.5,.5,'fit'), point(.9,.9,'fit'),
    point(.3,.3,'check'), point(.7,.7,'check')]), null)
  assert.equal(calibrate([...points.slice(0, 4), point(.01,.4,'check'), point(.7,.6,'check')]), null)
})
test('segnala errore elevato nei punti di verifica indipendenti', () => {
  const changed = points.map(p => ({ ...p }))
  changed[4].lat += .001
  assert.ok(calibrate(changed).checkError > 15)
})
