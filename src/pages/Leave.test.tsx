import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthContext, type AuthState } from '../auth/context'
import { mock } from '../test/supabaseMock'
import type { Role } from '../lib/types'

vi.mock('../lib/supabase', async () => (await import('../test/supabaseMock')).mockModule)
import { Leave } from './Leave'

const base = { org_id: 'o', reason: null, decided_by: null, decided_at: null }
const mine = { ...base, id: 'r1', user_id: 'me', type: 'annual', start_date: '2027-03-01', end_date: '2027-03-05', status: 'pending' }
const theirs = { ...base, id: 'r2', user_id: 'sam', type: 'sick', start_date: '2027-03-02', end_date: '2027-03-02', status: 'pending' }
const approved = { ...mine, id: 'r3', status: 'approved' }

function show(role: Role) {
  const auth: AuthState = { loading: false, session: null, user: { id: 'me' }, membership: { org_id: 'o', role, orgs: null }, signOut: async () => {} }
  return render(<AuthContext.Provider value={auth}><MemoryRouter><Leave /></MemoryRouter></AuthContext.Provider>)
}
beforeEach(() => {
  mock.reset()
  mock.tables.leave_requests = [mine, theirs, approved]
  mock.tables.profiles = [{ id: 'sam', full_name: 'Sam Smith' }, { id: 'me', full_name: 'Me' }]
})

describe('Leave', () => {
  it('staff see only the form and their own requests, with status in words', async () => {
    mock.tables.leave_requests = [mine, approved] // RLS would only return their own
    show('staff')
    expect(await screen.findByText('Pending')).toBeInTheDocument()
    expect(screen.getByText('Approved')).toBeInTheDocument()
    expect(screen.queryByText('Needs approval')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Approve' })).not.toBeInTheDocument()
  })

  it('sends a request for yourself as pending (no status field is sent)', async () => {
    show('staff')
    await screen.findByText('My requests')
    expect(screen.getByLabelText('From')).toHaveValue(screen.getByLabelText('To').getAttribute('value'))
    await userEvent.clear(screen.getByLabelText('From'))
    await userEvent.type(screen.getByLabelText('From'), '2027-06-01')
    await userEvent.clear(screen.getByLabelText('To'))
    await userEvent.type(screen.getByLabelText('To'), '2027-06-03')
    await userEvent.click(screen.getByRole('button', { name: 'Send request' }))
    await waitFor(() => expect(mock.calls.some((c) => c.op === 'insert')).toBe(true))
    const call = mock.calls.find((c) => c.op === 'insert')!
    expect(call).toMatchObject({ table: 'leave_requests', args: { org_id: 'o', user_id: 'me', type: 'annual', start_date: '2027-06-01', end_date: '2027-06-03' } })
    expect(call.args).not.toHaveProperty('status')
  })

  it('withdraws a pending request', async () => {
    mock.tables.leave_requests = [mine]
    show('staff')
    await userEvent.click(await screen.findByRole('button', { name: 'Withdraw' }))
    await waitFor(() => expect(mock.calls).toContainEqual({ op: 'delete', table: 'leave_requests', args: { id: 'r1' } }))
  })

  it('a supervisor can approve and decline others’ requests, by name', async () => {
    show('supervisor')
    const section = await screen.findByRole('region', { name: 'Needs approval' })
    expect(within(section).getByText(/Sam Smith/)).toBeInTheDocument()
    await userEvent.click(within(section).getByRole('button', { name: 'Approve' }))
    await waitFor(() => expect(mock.calls).toContainEqual({ op: 'rpc', name: 'decide_leave', args: { p_id: 'r2', p_approve: true } }))
    await userEvent.click(within(section).getByRole('button', { name: 'Decline' }))
    await waitFor(() => expect(mock.calls).toContainEqual({ op: 'rpc', name: 'decide_leave', args: { p_id: 'r2', p_approve: false } }))
  })

  it('a supervisor is not offered approval of their own request; an owner is', async () => {
    mock.tables.leave_requests = [mine]
    const { unmount } = show('supervisor')
    await screen.findByText('Pending')
    expect(screen.queryByText('Needs approval')).not.toBeInTheDocument()
    unmount()
    show('owner')
    expect(await screen.findByRole('region', { name: 'Needs approval' })).toBeInTheDocument()
  })
})
