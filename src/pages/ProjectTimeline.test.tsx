import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthContext, type AuthState } from '../auth/context'
import type { Role } from '../lib/types'

const h = vi.hoisted(() => ({ updates: [] as unknown[], rpcs: [] as unknown[] }))

const stages = [
  { id: 's1', org_id: 'o', project_id: 'p1', name: 'Site start', position: 1, planned_start: '2027-01-01', planned_end: '2027-01-07', actual_start: '2027-01-01', actual_end: '2027-01-06', status: 'on_time' },
  { id: 's2', org_id: 'o', project_id: 'p1', name: 'Slab', position: 2, planned_start: '2027-01-08', planned_end: '2027-01-21', actual_start: '2027-01-09', actual_end: null, status: 'delayed' },
  { id: 's3', org_id: 'o', project_id: 'p1', name: 'Frame', position: 3, planned_start: '2027-01-22', planned_end: '2027-02-11', actual_start: null, actual_end: null, status: 'at_risk' },
]
const project = { id: 'p1', name: 'Smith Residence', site_address: '1 Example St', start_date: '2027-01-01', target_end: '2027-06-30', status: 'active' }
let stageRows: unknown[] = stages

vi.mock('../lib/supabase', () => {
  const read = (table: string) => {
    const q: Record<string, unknown> = {}
    for (const m of ['select', 'eq', 'order']) q[m] = () => q
    q.maybeSingle = () => Promise.resolve({ data: table === 'projects' ? project : null, error: null })
    q.then = (resolve: (v: unknown) => void) => resolve({ data: table === 'project_stages_status' ? stageRows : [], error: null })
    return q
  }
  return {
    supabaseConfigured: true,
    supabase: {
      from: (table: string) => ({
        ...read(table),
        update: (changes: unknown) => {
          h.updates.push({ table, changes })
          return { eq: () => Promise.resolve({ error: null }) }
        },
      }),
      rpc: (...a: unknown[]) => {
        h.rpcs.push(a)
        return Promise.resolve({ data: 7, error: null })
      },
    },
  }
})

import { ProjectTimeline } from './ProjectTimeline'

function show(role: Role) {
  const auth: AuthState = { loading: false, session: null, user: { id: 'u' }, membership: { org_id: 'o', role, orgs: null }, signOut: async () => {} }
  return render(
    <AuthContext.Provider value={auth}>
      <MemoryRouter initialEntries={['/staff/projects/p1']}>
        <Routes><Route path="/staff/projects/:id" element={<ProjectTimeline />} /></Routes>
      </MemoryRouter>
    </AuthContext.Provider>,
  )
}

beforeEach(() => {
  h.updates.length = 0
  h.rpcs.length = 0
  stageRows = stages
})

describe('ProjectTimeline', () => {
  it('shows every stage with its status as text, plus the project’s worst status', async () => {
    show('staff')
    expect(await screen.findByText('Site start')).toBeInTheDocument()
    expect(screen.getByText('Slab')).toBeInTheDocument()
    expect(screen.getByText('Frame')).toBeInTheDocument()
    expect(screen.getAllByText('Delayed').length).toBe(2) // Slab + project summary
    expect(screen.getByText('At risk')).toBeInTheDocument()
    expect(screen.getByText('On time')).toBeInTheDocument()
    expect(screen.getByText(/Finished/)).toBeInTheDocument()
    expect(screen.getByText('Not started')).toBeInTheDocument()
  })

  it('staff and clients get no edit controls', async () => {
    for (const role of ['staff', 'client'] as const) {
      const { unmount } = show(role)
      await screen.findByText('Site start')
      expect(screen.queryByRole('button', { name: /today/i })).not.toBeInTheDocument()
      expect(screen.queryByText('Planned start')).not.toBeInTheDocument()
      unmount()
    }
  })

  it('managers can start and finish stages', async () => {
    show('supervisor')
    await screen.findByText('Site start')
    await userEvent.click(screen.getByRole('button', { name: 'Start today' }))
    await waitFor(() => expect(h.updates).toHaveLength(1))
    expect(h.updates[0]).toMatchObject({ table: 'project_stages', changes: { actual_start: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/) } })
    await userEvent.click(screen.getAllByRole('button', { name: 'Finish today' })[0])
    await waitFor(() => expect(h.updates).toHaveLength(2))
    expect(h.updates[1]).toMatchObject({ changes: { actual_end: expect.any(String), actual_start: '2027-01-09' } })
  })

  it('managers can add the default stages to an empty project; staff cannot', async () => {
    stageRows = []
    const { unmount } = show('staff')
    expect(await screen.findByText('No stages yet.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Add default stages' })).not.toBeInTheDocument()
    unmount()
    show('owner')
    await userEvent.click(await screen.findByRole('button', { name: 'Add default stages' }))
    await waitFor(() => expect(h.rpcs).toEqual([['apply_stage_templates', { p_project: 'p1' }]]))
  })
})
