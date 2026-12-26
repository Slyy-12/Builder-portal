import { describe, expect, it } from 'vitest'
import { shiftHours } from './hours'
import { fromSydneyInput, sydneyDayStart, toSydneyInput } from './time'

describe('shiftHours', () => {
  it('measures a finished shift to 2 decimals', () => {
    expect(shiftHours({ sign_on_at: '2027-01-04T21:00:00Z', sign_off_at: '2027-01-05T05:30:00Z' })).toBe(8.5)
    expect(shiftHours({ sign_on_at: '2027-01-04T21:00:00Z', sign_off_at: '2027-01-04T21:20:00Z' })).toBe(0.33)
  })
  it('counts an open shift up to now, never negative', () => {
    const on = '2027-01-04T21:00:00Z'
    expect(shiftHours({ sign_on_at: on, sign_off_at: null }, new Date('2027-01-04T23:00:00Z').getTime())).toBe(2)
    expect(shiftHours({ sign_on_at: on, sign_off_at: null }, new Date('2027-01-04T20:00:00Z').getTime())).toBe(0)
  })
})

describe('Sydney wall clock conversion', () => {
  it('converts in summer (UTC+11) and winter (UTC+10)', () => {
    expect(fromSydneyInput('2026-12-26T11:00')).toBe('2026-12-26T00:00:00.000Z')
    expect(fromSydneyInput('2026-07-01T10:00')).toBe('2026-07-01T00:00:00.000Z')
  })
  it('round-trips', () => {
    for (const iso of ['2026-12-26T00:00:00.000Z', '2026-07-01T05:45:00.000Z', '2027-04-03T14:00:00.000Z']) {
      expect(fromSydneyInput(toSydneyInput(iso))).toBe(iso)
    }
  })
  it('reads UTC as a Sydney wall clock', () => {
    expect(toSydneyInput('2026-12-25T13:30:00Z')).toBe('2026-12-26T00:30')
  })
  it('finds the start of a Sydney day', () => {
    expect(sydneyDayStart('2026-12-26')).toBe('2026-12-25T13:00:00.000Z')
  })
})
