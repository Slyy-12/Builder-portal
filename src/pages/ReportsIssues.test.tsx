import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthContext, type AuthState } from '../auth/context'
import { mock } from '../test/supabaseMock'
import type { Role } from '../lib/types'

vi.mock('../lib/supabase', async () => (await import('../test/supabaseMock')).mockModule)
import { IssueDetail } from './IssueDetail'
import { Issues } from './Issues'
import { Reports } from './Reports'

const issue = (over: object) => ({
  id: 'i1', org_id: 'o', project_id: 'p1', reporter_id: 'rep', title: 'Cracked block', description: 'North wall', severity: 'high', status: 'open',
  assigned_to: null, resolved_at: null, created_at: '2027-01-05T01:00:00Z', projects: { name: 'Smith Residence' }, ...over,
})

function show(ui: React.ReactElement, role: Role, path = '/') {
  const auth: AuthState = { loading: false, session: null, user: { id: 'me' }, membership: { org_id: 'o', role, orgs: null }, signOut: async () => {} }
  return render(
    <AuthContext.Provider value={auth}>
      <MemoryRouter initialEntries={[path]}>
        <Routes><Route path="/" element={ui} /><Route path="/staff/issues/:id" element={ui} /></Routes>
      </MemoryRouter>
    </AuthContext.Provider>,
  )
}

beforeEach(() => {
  mock.reset()
  mock.tables.projects = [{ id: 'p1', name: 'Smith Residence', site_address: null }]
  mock.tables.team_directory = [
    { user_id: 'rep', full_name: 'Riley Reporter', role: 'staff' }, { user_id: 'me', full_name: 'Me', role: 'staff' }, { user_id: 'sam', full_name: 'Sam Smith', role: 'staff' },
  ]
})

describe('Reports', () => {
  it('lists reports with project, author and the work done', async () => {
    mock.tables.site_reports = [{ id: 'r1', org_id: 'o', project_id: 'p1', author_id: 'rep', report_date: '2027-01-05', weather: 'Rain', work_done: 'Poured slab', issues_summary: 'Pump late', projects: { name: 'Smith Residence' } }]
    show(<Reports />, 'staff')
    expect(await screen.findByText('Poured slab')).toBeInTheDocument()
    expect(await screen.findByText(/Riley Reporter/)).toBeInTheDocument()
    expect(screen.getByText(/Pump late/)).toBeInTheDocument()
  })
  it('submits a report as yourself, with the project chosen', async () => {
    show(<Reports />, 'staff')
    await userEvent.click(await screen.findByRole('button', { name: '+ New site report' }))
    await userEvent.selectOptions(screen.getByLabelText('Project'), 'p1')
    await userEvent.type(screen.getByLabelText('Work done today'), 'Set out frame')
    await userEvent.click(screen.getByRole('button', { name: 'Save report' }))
    await waitFor(() => expect(mock.calls.some((c) => c.op === 'insert')).toBe(true))
    expect(mock.calls.find((c) => c.op === 'insert')).toMatchObject({
      table: 'site_reports', args: { org_id: 'o', author_id: 'me', project_id: 'p1', work_done: 'Set out frame', weather: null },
    })
  })
})

describe('Issues', () => {
  beforeEach(() => {
    mock.tables.issues = [
      issue({ id: 'i1', title: 'Cracked block', severity: 'high' }),
      issue({ id: 'i2', title: 'Missing gate', severity: 'critical' }),
      issue({ id: 'i3', title: 'Old leak', status: 'resolved', resolved_at: '2027-01-02T00:00:00Z' }),
    ]
  })
  it('shows open issues most urgent first, with counts per tab', async () => {
    show(<Issues />, 'staff')
    await screen.findByText('Missing gate')
    expect(screen.getAllByText(/Cracked block|Missing gate/).map((e) => e.textContent)).toEqual(['Missing gate', 'Cracked block'])
    expect(screen.getByRole('tab', { name: 'Open (2)' })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'Resolved (1)' })).toBeInTheDocument()
  })
  it('switches to resolved', async () => {
    show(<Issues />, 'staff')
    await userEvent.click(await screen.findByRole('tab', { name: /Resolved/ }))
    expect(await screen.findByText('Old leak')).toBeInTheDocument()
    expect(screen.queryByText('Missing gate')).not.toBeInTheDocument()
  })
  it('reports a new issue as yourself, with the chosen severity', async () => {
    show(<Issues />, 'staff')
    await userEvent.click(await screen.findByRole('button', { name: '+ Report an issue' }))
    await userEvent.selectOptions(screen.getByLabelText('Project'), 'p1')
    await userEvent.type(screen.getByLabelText('What’s the problem?'), 'Water pooling')
    await userEvent.selectOptions(screen.getByLabelText('How serious?'), 'critical')
    await userEvent.click(screen.getByRole('button', { name: 'Report issue' }))
    await waitFor(() => expect(mock.calls.some((c) => c.op === 'insert')).toBe(true))
    const call = mock.calls.find((c) => c.op === 'insert')!
    expect(call).toMatchObject({ table: 'issues', args: { org_id: 'o', reporter_id: 'me', project_id: 'p1', title: 'Water pooling', severity: 'critical' } })
    expect(call.args).not.toHaveProperty('status')
    expect(call.args).not.toHaveProperty('assigned_to')
  })
})

describe('IssueDetail', () => {
  const open = (role: Role, over: object = {}) => {
    mock.tables.issues = [issue(over)]
    return show(<IssueDetail />, role, '/staff/issues/i1')
  }
  it('a manager can assign, and move the status', async () => {
    open('supervisor')
    await userEvent.selectOptions(await screen.findByLabelText('Assign to'), 'sam')
    await waitFor(() => expect(mock.calls).toContainEqual({ op: 'rpc', name: 'assign_issue', args: { p_id: 'i1', p_user: 'sam' } }))
    await userEvent.click(screen.getByRole('button', { name: 'Start work' }))
    await waitFor(() => expect(mock.calls).toContainEqual({ op: 'rpc', name: 'set_issue_status', args: { p_id: 'i1', p_status: 'in_progress' } }))
  })
  it('the assignee can move it but not reassign', async () => {
    open('staff', { assigned_to: 'me' })
    await userEvent.click(await screen.findByRole('button', { name: 'Mark resolved' }))
    await waitFor(() => expect(mock.calls).toContainEqual({ op: 'rpc', name: 'set_issue_status', args: { p_id: 'i1', p_status: 'resolved' } }))
    expect(screen.queryByLabelText('Assign to')).not.toBeInTheDocument()
  })
  it('other staff (even the reporter) can read it but get no controls', async () => {
    open('staff', { reporter_id: 'me' })
    expect(await screen.findByText('Cracked block')).toBeInTheDocument()
    expect(screen.queryByRole('group', { name: 'Change status' })).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Assign to')).not.toBeInTheDocument()
  })
})
