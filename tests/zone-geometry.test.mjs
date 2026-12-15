import test from 'node:test'
import assert from 'node:assert/strict'
import { suggestZone } from '../src/map/zoneGeometry.ts'
import { POLVERIGI_MAP_ID, ZONE_SHAPES } from '../src/map/zoneShapes.ts'

// Coordinate della bozza di verifica, convertite nello spazio della mappa.
const at = (x, y) => [(x + 383.818) / 1798.4013, (y + 102.706) / 1072.1557]
const suggest = (x, y) => suggestZone(POLVERIGI_MAP_ID, ...at(x, y))

test('propone le tre zone e riconosce le aree esterne', () => {
  assert.deepEqual(suggest(155, 190), { kind: 'zone', name: 'Borgo' })
  assert.deepEqual(suggest(485, 370), { kind: 'zone', name: 'Roccolo' })
  assert.deepEqual(suggest(700, 515), { kind: 'zone', name: 'Piazza' })
  assert.deepEqual(suggest(705, 385), { kind: 'outside' })
})

test('il confine richiede una scelta esplicita', () => {
  assert.deepEqual(suggest(311, 393), { kind: 'boundary' })
})

test('altre mappe e coordinate non valide non ricevono suggerimenti', () => {
  assert.deepEqual(suggestZone('altra-mappa', 0.5, 0.5), { kind: 'unsupported' })
  for (const [x, y] of [[NaN, 0], [0, Infinity], [-1, 0], [0, 1.01]]) {
    assert.deepEqual(suggestZone(POLVERIGI_MAP_ID, x, y), { kind: 'unsupported' })
  }
})

test('i perimetri sono semplici e non si attraversano', () => {
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1]]
  const cross = (a, b) => a[0] * b[1] - a[1] * b[0]
  function crosses(a, b, c, d) {
    const r = sub(b, a), s = sub(d, c), den = cross(r, s)
    if (Math.abs(den) < 1e-12) return false
    const t = cross(sub(c, a), s) / den, u = cross(sub(c, a), r) / den
    return t > 1e-7 && t < 1 - 1e-7 && u > 1e-7 && u < 1 - 1e-7
  }
  const rings = Object.values(ZONE_SHAPES)
  for (let n = 0; n < rings.length; n++) {
    const p = rings[n]
    for (let m = n; m < rings.length; m++) {
      const q = rings[m]
      for (let i = 0; i < p.length; i++) for (let j = 0; j < q.length; j++) {
        if (n === m && (i === j || (i + 1) % p.length === j || (j + 1) % p.length === i)) continue
        assert.equal(crosses(p[i], p[(i + 1) % p.length], q[j], q[(j + 1) % q.length]), false)
      }
    }
  }
})
