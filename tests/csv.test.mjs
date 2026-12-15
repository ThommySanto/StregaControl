import test from 'node:test'
import assert from 'node:assert/strict'
import { csvCell, serializeCsv } from '../src/inventory/downloadCsv.ts'

test('quotes and newlines are escaped', () => {
  assert.equal(csvCell('A "B"\nC'), '"A ""B""\nC"')
})
test('spreadsheet formulas are neutralized', () => {
  for (const value of ['=1+1', ' +SUM(A1)', '\t@command', '-1+2']) {
    assert.ok(csvCell(value).startsWith('"\''))
  }
})
test('CSV includes UTF-8 marker and CRLF rows', () => {
  assert.equal(serializeCsv([['Nome','Quantità'], ['Cassa',2]]), '\ufeff"Nome","Quantità"\r\n"Cassa","2"')
})
