import type { Membership, Role } from './types'

const PRIORITY: Role[] = ['owner', 'supervisor', 'staff', 'client', 'trade']

export const STAFF_ROLES: Role[] = ['owner', 'supervisor', 'staff']
export const MANAGER_ROLES: Role[] = ['owner', 'supervisor']

/** The membership the app acts as: the highest-ranking role the user holds. */
export function primaryMembership(memberships: Membership[]): Membership | null {
  return [...memberships].sort((a, b) => PRIORITY.indexOf(a.role) - PRIORITY.indexOf(b.role))[0] ?? null
}

/** Where a signed-in user lands. Roles are also enforced in the database (RLS), not just here. */
export function homeFor(role: Role | null | undefined): string {
  if (role && STAFF_ROLES.includes(role)) return '/staff'
  if (role === 'client') return '/client'
  return '/no-access'
}
