import test from 'node:test'
import assert from 'node:assert/strict'
import { layoutMapLabels } from '../src/exports/mapLabels.ts'

test('printed labels preserve anchors and separate coincident elements', () => {
  const labels = layoutMapLabels([{ x: .5, y: .5 }, { x: .5, y: .5 }], 1600, 900, 10)
  assert.deepEqual(labels.map(p => [p.x, p.y, p.number]), [[800, 450, 1], [800, 450, 2]])
  assert.ok(Math.hypot(labels[0].labelX - labels[1].labelX, labels[0].labelY - labels[1].labelY) >= 23)
})

test('labels at the edge are moved into the map', () => {
  const [label] = layoutMapLabels([{ x: 0, y: 0 }], 1600, 900, 10)
  assert.ok(label.labelX >= 10 && label.labelY >= 10)
  assert.equal(label.x, 0)
  assert.equal(label.y, 0)
})
