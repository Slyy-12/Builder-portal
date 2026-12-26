import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import { AuthContext, type AuthState } from '../auth/context'
import type { Role } from '../lib/types'
import { RequireRole } from './Guard'

function at(auth: Partial<AuthState>, role: Role[]) {
  const value: AuthState = { loading: false, session: null, user: null, membership: null, signOut: async () => {}, ...auth }
  return render(
    <AuthContext.Provider value={value}>
      <MemoryRouter initialEntries={['/staff']}>
        <Routes>
          <Route path="/staff" element={<RequireRole roles={role}><p>staff area</p></RequireRole>} />
          <Route path="/login" element={<p>login page</p>} />
          <Route path="/client" element={<p>client area</p>} />
          <Route path="/no-access" element={<p>no access page</p>} />
        </Routes>
      </MemoryRouter>
    </AuthContext.Provider>,
  )
}
const member = (role: Role) => ({ user: { id: 'u' }, membership: { org_id: 'o', role, orgs: null } })

describe('RequireRole', () => {
  it('signed-out visitors go to login', () => {
    at({}, ['staff'])
    expect(screen.getByText('login page')).toBeInTheDocument()
  })
  it('lets the right role in', () => {
    at(member('staff'), ['staff', 'supervisor', 'owner'])
    expect(screen.getByText('staff area')).toBeInTheDocument()
  })
  it('sends a client away from the staff area to their own home', () => {
    at(member('client'), ['staff', 'supervisor', 'owner'])
    expect(screen.getByText('client area')).toBeInTheDocument()
  })
  it('sends someone with no membership to no-access', () => {
    at({ user: { id: 'u' } }, ['staff'])
    expect(screen.getByText('no access page')).toBeInTheDocument()
  })
  it('shows nothing private while loading', () => {
    at({ loading: true }, ['staff'])
    expect(screen.queryByText('staff area')).not.toBeInTheDocument()
  })
})
