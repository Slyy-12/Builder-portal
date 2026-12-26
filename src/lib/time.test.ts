import { describe, expect, it } from 'vitest'
import { formatDuration, formatTime, sydneyDay } from './time'

describe('time (stored UTC, shown in Australia/Sydney)', () => {
  it('shows summer time (AEDT, UTC+11)', () => {
    expect(formatTime('2026-12-26T00:00:00Z')).toMatch(/11:00\s?am/i)
  })
  it('shows winter time (AEST, UTC+10)', () => {
    expect(formatTime('2026-07-01T00:00:00Z')).toMatch(/10:00\s?am/i)
  })
  it('puts a late-evening UTC instant on the next Sydney day', () => {
    expect(sydneyDay('2026-12-25T14:00:00Z')).toBe('2026-12-26')
    expect(sydneyDay('2026-12-25T12:59:00Z')).toBe('2026-12-25')
  })
  it('formats durations', () => {
    expect(formatDuration(0)).toBe('0 m')
    expect(formatDuration(135 * 60000)).toBe('2 h 15 m')
    expect(formatDuration(-5)).toBe('0 m')
  })
})
