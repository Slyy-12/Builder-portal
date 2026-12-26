import { describe, expect, it } from 'vitest'
import { byUrgency } from './issues'

describe('byUrgency', () => {
  it('puts the most severe first, then the newest', () => {
    const list = [
      { id: 'a', severity: 'low' as const, created_at: '2027-01-03' },
      { id: 'b', severity: 'critical' as const, created_at: '2027-01-01' },
      { id: 'c', severity: 'high' as const, created_at: '2027-01-02' },
      { id: 'd', severity: 'high' as const, created_at: '2027-01-04' },
    ]
    expect(byUrgency(list).map((i) => i.id)).toEqual(['b', 'd', 'c', 'a'])
    expect(list[0].id).toBe('a') // input is not mutated
  })
})
