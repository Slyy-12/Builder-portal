import { describe, expect, it } from 'vitest'
import { neutralise, toCsv } from './csv'

describe('CSV export', () => {
  it.each(['=1+1', '+61400', '-2+3', '@SUM(A1)', '\tcmd', '\rcmd'])('neutralises %j', (cell) => {
    expect(neutralise(cell)).toBe(`'${cell}`)
  })
  it('leaves ordinary text alone', () => {
    expect(neutralise('Sam Smith')).toBe('Sam Smith')
    expect(neutralise('2027-01-04')).toBe('2027-01-04')
    expect(neutralise('Office / other')).toBe('Office / other')
  })
  it('neutralises hostile names and sites in a real export', () => {
    const csv = toCsv(['Date', 'Person', 'Site', 'Hours'], [['2027-01-04', '=HYPERLINK("http://x")', '@evil', 7.5]])
    expect(csv).toContain(`"'=HYPERLINK(""http://x"")"`)
    expect(csv).toContain(",'@evil,")
    expect(csv.split('\r\n')[1].endsWith(',7.5')).toBe(true)
  })
  it('quotes commas, quotes and newlines', () => {
    const csv = toCsv(['a'], [['x, y'], ['say "hi"'], ['two\nlines']])
    expect(csv).toBe('a\r\n"x, y"\r\n"say ""hi"""\r\n"two\nlines"\r\n')
  })
  it('writes numbers as numbers (a negative number is not a formula) and blanks as empty', () => {
    expect(toCsv(['n', 'b'], [[-1.5, null]])).toBe('n,b\r\n-1.5,\r\n')
  })
})
