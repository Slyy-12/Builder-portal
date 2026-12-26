import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthContext, type AuthState } from '../auth/context'
import { mock } from '../test/supabaseMock'

vi.mock('../lib/supabase', async () => (await import('../test/supabaseMock')).mockModule)
const downloads = vi.hoisted(() => ({ calls: [] as [string, string][] }))
vi.mock('../lib/csv', async (orig) => ({
  ...(await orig<typeof import('../lib/csv')>()),
  downloadCsv: (name: string, csv: string) => downloads.calls.push([name, csv]),
}))
import { TeamTimesheets } from './TeamTimesheets'

const shift = (id: string, user: string, on: string, off: string | null, project: string | null) => ({
  id, org_id: 'o', user_id: user, project_id: project && 'p', location_kind: project ? 'project' : 'office_other',
  sign_on_at: on, sign_off_at: off, notes: null, projects: project ? { name: project } : null,
})

beforeEach(() => {
  mock.reset()
  downloads.calls.length = 0
  mock.tables.timesheets = [
    shift('t1', 'u1', '2026-12-25T21:00:00Z', '2026-12-26T05:30:00Z', 'Smith Residence'),
    shift('t2', 'u2', '2026-12-25T22:00:00Z', '2026-12-26T02:00:00Z', null),
  ]
  mock.tables.profiles = [{ id: 'u1', full_name: '=HYPERLINK("http://evil")' }, { id: 'u2', full_name: 'Alex Lee' }]
  const auth: AuthState = { loading: false, session: null, user: { id: 'sup' }, membership: { org_id: 'o', role: 'supervisor', orgs: null }, signOut: async () => {} }
  render(<AuthContext.Provider value={auth}><MemoryRouter><TeamTimesheets /></MemoryRouter></AuthContext.Provider>)
})

describe('TeamTimesheets', () => {
  it('shows each person’s shifts and totals in hours', async () => {
    expect(await screen.findByText(/Alex Lee · Office \/ other/)).toBeInTheDocument()
    expect(screen.getAllByText(/8\.50 h/).length).toBeGreaterThanOrEqual(2)
    expect(screen.getAllByText(/4\.00 h/).length).toBeGreaterThan(0)
  })

  it('exports hours only (no pay columns) with hostile text neutralised', async () => {
    await userEvent.click(await screen.findByRole('button', { name: /Export hours/ }))
    expect(downloads.calls).toHaveLength(1)
    const [name, csv] = downloads.calls[0]
    expect(name).toMatch(/^rocksalt-hours_\d{4}-\d{2}-\d{2}_to_\d{4}-\d{2}-\d{2}\.csv$/)
    const [header, ...lines] = csv.trim().split('\r\n')
    expect(header).toBe('Date,Person,Site,Sign on,Sign off,Hours')
    expect(header.toLowerCase()).not.toMatch(/rate|pay|wage|\$/)
    expect(lines).toHaveLength(2)
    expect(csv).toContain(`"'=HYPERLINK(""http://evil"")"`)
    expect(csv).toContain('Smith Residence')
    expect(lines[0]).toMatch(/,8\.5$/)
  })

  it('saves a correction in UTC, converted from the Sydney time typed', async () => {
    await userEvent.click((await screen.findAllByRole('button', { name: 'Correct' }))[0])
    const on = screen.getByLabelText(/Sign on/)
    await userEvent.clear(on)
    await userEvent.type(on, '2026-12-26T08:15')
    await userEvent.click(screen.getByRole('button', { name: 'Save correction' }))
    await waitFor(() => expect(mock.calls.some((c) => c.op === 'update')).toBe(true))
    const call = mock.calls.find((c) => c.op === 'update')!
    expect(call).toMatchObject({ table: 'timesheets', args: { sign_on_at: '2026-12-25T21:15:00.000Z', where: { id: expect.any(String) } } })
  })
})
