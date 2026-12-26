import type { ReactNode } from 'react'
import { Navigate } from 'react-router-dom'
import { useAuth } from '../auth/context'
import { homeFor } from '../lib/roles'
import type { Role } from '../lib/types'

/** Route guard: signed out -> login; wrong role -> that role's own home. The database enforces this too. */
export function RequireRole({ roles, children }: { roles: Role[]; children: ReactNode }) {
  const { loading, user, membership } = useAuth()
  if (loading) return <p className="p-6 text-stone-600">Loading…</p>
  if (!user) return <Navigate to="/login" replace />
  if (!membership || !roles.includes(membership.role)) return <Navigate to={homeFor(membership?.role)} replace />
  return <>{children}</>
}
