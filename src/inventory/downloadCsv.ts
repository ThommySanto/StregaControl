export function csvCell(value: string | number | null): string {
  let text = String(value ?? '')
  // Neutralize spreadsheet formulas, including whitespace-prefixed values.
  if (/^[\s\u0000-\u001f]*[=+@-]/.test(text)) text = "'" + text
  return '"' + text.replace(/"/g, '""') + '"'
}

export function serializeCsv(rows: (string | number | null)[][]): string {
  return '\ufeff' + rows.map(row => row.map(csvCell).join(',')).join('\r\n')
}

export function downloadCsv(filename: string, rows: (string | number | null)[][]) {
  const blob = new Blob([serializeCsv(rows)], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url; anchor.download = filename; anchor.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
