import test from 'node:test'
import assert from 'node:assert/strict'
import { canMarkReady, filterSurveyElements, surveyProgress } from '../src/survey/survey.ts'

const item = (id, name, category, zone_id, status) => ({
  id, name, category, zone_id, status, type: name.toLowerCase(), quantity: 1,
})
const rows = [
  item('1', 'Cassa', 'audio', 'roccolo', 'pianificato'),
  item('2', 'Barra LED', 'luci', 'roccolo', 'pronto'),
  item('3', 'Gazebo', 'allestimento', 'piazza', 'completato'),
  item('4', 'Faretto', 'luci', null, 'annullato'),
]
const all = { query: '', category: '', status: '' }

test('elenco filtra per zona, categoria, stato e ricerca senza modificare i dati', () => {
  const original = structuredClone(rows)
  assert.deepEqual(filterSurveyElements(rows, 'roccolo', all).map(e => e.id), ['2', '1'])
  assert.deepEqual(filterSurveyElements(rows, '', { ...all, category: 'luci' }).map(e => e.id), ['2', '4'])
  assert.deepEqual(filterSurveyElements(rows, '', { ...all, status: 'completato' }).map(e => e.id), ['3'])
  assert.deepEqual(filterSurveyElements(rows, '', { ...all, query: '  CASSA ' }).map(e => e.id), ['1'])
  assert.deepEqual(rows, original)
})

test('azione rapida disponibile solo per schede modificabili e non concluse', () => {
  assert.equal(canMarkReady(rows[0], true), true)
  assert.equal(canMarkReady(rows[0], false), false)
  for (const row of rows.slice(1)) assert.equal(canMarkReady(row, true), false)
})

test('avanzamento per schede, esclusi gli annullati e rispettata la zona', () => {
  assert.deepEqual(surveyProgress(rows, ''), { ready: 2, total: 3 })
  assert.deepEqual(surveyProgress(rows, 'roccolo'), { ready: 1, total: 2 })
  assert.deepEqual(surveyProgress(rows, 'borgo'), { ready: 0, total: 0 })
})
