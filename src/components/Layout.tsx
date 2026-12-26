import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../auth/context'
import { MANAGER_ROLES, STAFF_ROLES } from '../lib/roles'

export function Layout({ title, children }: { title?: string; children: ReactNode }) {
  const { user, membership, signOut } = useAuth()
  const isManager = !!membership && MANAGER_ROLES.includes(membership.role)
  const isStaff = !!membership && STAFF_ROLES.includes(membership.role)
  return (
    <div className="flex min-h-dvh flex-col bg-stone-50 text-stone-900">
      <header className="bg-stone-900 px-4 py-3 text-stone-50">
        <div className="flex items-center justify-between">
          <Link to="/" className="text-lg font-bold">Rock Salt</Link>
          {user && (
            <div className="flex items-center gap-3 text-sm">
              <span className="hidden sm:inline">{membership?.role}</span>
              <button onClick={() => void signOut()} className="min-h-11 rounded border border-stone-500 px-3">
                Sign out
              </button>
            </div>
          )}
        </div>
        {isStaff && (
          <nav aria-label="Main" className="mt-2 flex flex-wrap gap-1">
            {[
              ['/staff', 'Today'], ['/staff/projects', 'Projects'], ['/staff/timesheets', 'Timesheets'], ['/staff/leave', 'Leave'], ['/staff/reports', 'Reports'], ['/staff/issues', 'Issues'],
              ...(isManager ? [['/staff/team', 'Team']] : []),
            ].map(([to, label]) => (
              <Link key={to} to={to} className="min-h-11 rounded px-3 py-2 hover:bg-stone-700">{label}</Link>
            ))}
          </nav>
        )}
      </header>
      <main className="mx-auto w-full max-w-xl flex-1 p-4">
        {title && <h1 className="mb-4 text-2xl font-bold">{title}</h1>}
        {children}
      </main>
      <footer className="p-4 text-center text-sm text-stone-600">Built by NxtGen Services</footer>
    </div>
  )
}
