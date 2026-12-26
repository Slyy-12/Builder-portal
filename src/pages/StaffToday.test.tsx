import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthContext, type AuthState } from '../auth/context'

const rpc = vi.fn()
let shifts: unknown[] = []

vi.mock('../lib/supabase', () => {
  const query = (data: () => unknown[]) => {
    const q: Record<string, unknown> = {}
    for (const m of ['select', 'in', 'order', 'eq', 'limit']) q[m] = () => q
    q.then = (resolve: (v: unknown) => void) => resolve({ data: data(), error: null })
    return q
  }
  return {
    supabaseConfigured: true,
    supabase: {
      from: (table: string) => query(() => (table === 'projects' ? [{ id: 'p1', name: 'Smith Residence', site_address: null }] : shifts)),
      rpc: (...args: unknown[]) => rpc(...args),
    },
  }
})

import { StaffToday } from './StaffToday'

const auth: AuthState = {
  loading: false,
  session: null,
  user: { id: 'u1' },
  membership: { org_id: 'org1', role: 'staff', orgs: { name: 'Rock Salt' } },
  signOut: async () => {},
}

function renderToday() {
  return render(
    <AuthContext.Provider value={auth}>
      <MemoryRouter><StaffToday /></MemoryRouter>
    </AuthContext.Provider>,
  )
}

beforeEach(() => {
  rpc.mockReset()
  rpc.mockResolvedValue({ data: {}, error: null })
  shifts = []
})

describe('Today: sign on', () => {
  it('requires a site before you can sign on', async () => {
    renderToday()
    const button = await screen.findByRole('button', { name: 'Sign on' })
    expect(button).toBeDisabled()
    expect(screen.getByText('Choose a site to sign on.')).toBeInTheDocument()
  })

  it('offers each active project plus "Office / other"', async () => {
    renderToday()
    expect(await screen.findByRole('option', { name: 'Smith Residence' })).toBeInTheDocument()
    expect(screen.getByRole('option', { name: 'Office / other' })).toBeInTheDocument()
  })

  it('signs on to a project', async () => {
    renderToday()
    await userEvent.selectOptions(await screen.findByRole('combobox'), 'p1')
    await userEvent.click(screen.getByRole('button', { name: 'Sign on' }))
    await waitFor(() => expect(rpc).toHaveBeenCalledWith('sign_on', { p_org: 'org1', p_project: 'p1', p_notes: null }))
  })

  it('"Office / other" signs on with no project', async () => {
    renderToday()
    await userEvent.selectOptions(await screen.findByRole('combobox'), 'office')
    await userEvent.click(screen.getByRole('button', { name: 'Sign on' }))
    await waitFor(() => expect(rpc).toHaveBeenCalledWith('sign_on', { p_org: 'org1', p_project: null, p_notes: null }))
  })

  it('shows a plain message if you are already signed on elsewhere', async () => {
    rpc.mockResolvedValue({ data: null, error: { code: '23505', message: 'Already signed on' } })
    renderToday()
    await userEvent.selectOptions(await screen.findByRole('combobox'), 'office')
    await userEvent.click(screen.getByRole('button', { name: 'Sign on' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('already signed on')
  })
})

describe('Today: open shift', () => {
  it('shows the current shift with a Sign off button instead of Sign on', async () => {
    shifts = [{ id: 's1', org_id: 'org1', user_id: 'u1', project_id: 'p1', location_kind: 'project',
      sign_on_at: new Date(Date.now() - 2 * 3600_000).toISOString(), sign_off_at: null, notes: null, projects: { name: 'Smith Residence' } }]
    renderToday()
    expect(await screen.findByText('You are signed on')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Sign on' })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Sign off' }))
    await waitFor(() => expect(rpc).toHaveBeenCalledWith('sign_off', { p_notes: null }))
  })
})
