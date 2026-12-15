import test from 'node:test'
import assert from 'node:assert/strict'
import { groupMaterials } from '../src/map/materialGroups.ts'

const item = (id, x, y, quantity = 1) => ({ id, x, y, quantity })
test('vicini su celle adiacenti vengono raggruppati senza cambiare i dati', () => {
  const items = [item('a', .099, .5, 4), item('b', .101, .5), item('c', .8, .5)]
  const original = structuredClone(items)
  assert.deepEqual(groupMaterials(items, 1000, 500, 10).map(g => g.map(e => e.id)), [['a','b'],['c']])
  assert.deepEqual(items, original)
})
test('sovrapposizioni restano selezionabili anche al massimo zoom', () => {
  const items = [item('a', .2, .2), item('b', .2, .2)]
  assert.equal(groupMaterials(items, 1000, 500, .01)[0].length, 2)
})
test('distanze a schermo separano posizioni distinte con lo zoom', () => {
  const items = [item('a', .2, .2), item('b', .21, .2)]
  assert.equal(groupMaterials(items, 1000, 500, 15).length, 1)
  assert.equal(groupMaterials(items, 1000, 500, 5).length, 2)
})
