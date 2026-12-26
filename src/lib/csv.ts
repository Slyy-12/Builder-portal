// Spreadsheet formula injection: a cell that starts with = + - @ (or tab / carriage return) can run
// as a formula when opened in Excel or Sheets. We prefix such text with an apostrophe so it stays text.
const DANGEROUS_START = /^[=+\-@\t\r]/

export function neutralise(cell: string): string {
  return DANGEROUS_START.test(cell) ? `'${cell}` : cell
}

function quote(cell: string): string {
  return /[",\r\n]/.test(cell) ? `"${cell.replace(/"/g, '""')}"` : cell
}

export type CsvCell = string | number | null | undefined

/** Build a CSV. Text cells are neutralised; numbers are written as plain numbers. */
export function toCsv(header: string[], rows: CsvCell[][]): string {
  const line = (cells: CsvCell[], isHeader = false) =>
    cells
      .map((c) => {
        if (c === null || c === undefined) return ''
        if (typeof c === 'number') return String(c)
        return quote(isHeader ? c : neutralise(c))
      })
      .join(',')
  return [line(header, true), ...rows.map((r) => line(r))].join('\r\n') + '\r\n'
}

export function downloadCsv(filename: string, csv: string) {
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}
