import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import { AuthContext, type AuthState } from '../auth/context'
import type { Role } from '../lib/types'
import { Layout } from './Layout'

function at(path: string, role: Role) {
  const auth: AuthState = { loading: false, session: null, user: { id: 'u' }, membership: { org_id: 'o', role, orgs: null }, signOut: async () => {} }
  return render(<AuthContext.Provider value={auth}><MemoryRouter initialEntries={[path]}><Layout title="x"><p>body</p></Layout></MemoryRouter></AuthContext.Provider>)
}

describe('main navigation', () => {
  it('marks the current page, and only that one', () => {
    at('/staff/leave', 'staff')
    expect(screen.getByRole('link', { name: 'Leave' })).toHaveAttribute('aria-current', 'page')
    expect(screen.getByRole('link', { name: 'Today' })).not.toHaveAttribute('aria-current')
  })
  it('Today is not highlighted on sub-pages of /staff', () => {
    at('/staff/projects', 'staff')
    expect(screen.getByRole('link', { name: 'Projects' })).toHaveAttribute('aria-current', 'page')
    expect(screen.getByRole('link', { name: 'Today' })).not.toHaveAttribute('aria-current')
  })
  it('only managers get the Team link; clients get no staff navigation', () => {
    const { unmount } = at('/staff', 'staff')
    expect(screen.queryByRole('link', { name: 'Team' })).not.toBeInTheDocument()
    unmount()
    const m = at('/staff', 'supervisor')
    expect(screen.getByRole('link', { name: 'Team' })).toBeInTheDocument()
    m.unmount()
    at('/client', 'client')
    expect(screen.queryByRole('navigation', { name: 'Main' })).not.toBeInTheDocument()
  })
})
