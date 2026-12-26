import { describe, expect, it } from 'vitest'
import { formatDay, stageState, worstStatus } from './stages'

describe('stages helpers', () => {
  it('a project is as healthy as its worst stage', () => {
    expect(worstStatus([])).toBeNull()
    expect(worstStatus([{ status: 'on_time' }, { status: 'on_time' }])).toBe('on_time')
    expect(worstStatus([{ status: 'on_time' }, { status: 'at_risk' }])).toBe('at_risk')
    expect(worstStatus([{ status: 'delayed' }, { status: 'at_risk' }, { status: 'on_time' }])).toBe('delayed')
  })
  it('formats date-only strings without shifting the day', () => {
    expect(formatDay('2027-01-04')).toContain('4')
    expect(formatDay('2027-01-04')).toMatch(/Jan/)
    expect(formatDay('2026-12-31')).toMatch(/31/)
  })
  it('works out a stage’s state from its actual dates', () => {
    expect(stageState({ actual_start: null, actual_end: null })).toBe('not_started')
    expect(stageState({ actual_start: '2027-01-01', actual_end: null })).toBe('in_progress')
    expect(stageState({ actual_start: '2027-01-01', actual_end: '2027-01-05' })).toBe('done')
  })
})
