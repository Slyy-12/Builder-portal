import { describe, expect, it } from 'vitest'
import { homeFor, primaryMembership } from './roles'
import type { Membership } from './types'

const m = (role: Membership['role']): Membership => ({ org_id: 'o', role, orgs: null })

describe('role routing', () => {
  it('sends staff roles to the staff home, clients to the client home', () => {
    expect(homeFor('owner')).toBe('/staff')
    expect(homeFor('supervisor')).toBe('/staff')
    expect(homeFor('staff')).toBe('/staff')
    expect(homeFor('client')).toBe('/client')
  })
  it('sends trades, and people with no membership, to no-access', () => {
    expect(homeFor('trade')).toBe('/no-access')
    expect(homeFor(null)).toBe('/no-access')
    expect(homeFor(undefined)).toBe('/no-access')
  })
  it('acts as the highest-ranking role', () => {
    expect(primaryMembership([m('client'), m('supervisor')])?.role).toBe('supervisor')
    expect(primaryMembership([])).toBeNull()
  })
})
