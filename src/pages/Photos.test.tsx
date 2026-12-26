import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthContext, type AuthState } from '../auth/context'
import { mock } from '../test/supabaseMock'
import type { Role } from '../lib/types'

vi.mock('../lib/supabase', async () => (await import('../test/supabaseMock')).mockModule)
vi.mock('../lib/image', () => ({ prepareImage: async () => new Blob(['x'.repeat(1234)], { type: 'image/jpeg' }), fitWithin: () => ({ width: 1, height: 1 }) }))
import { Reports } from './Reports'

const jpeg = (name: string) => new File(['data'], name, { type: 'image/jpeg' })

function show(role: Role = 'staff') {
  const auth: AuthState = { loading: false, session: null, user: { id: 'me' }, membership: { org_id: 'o', role, orgs: null }, signOut: async () => {} }
  return render(<AuthContext.Provider value={auth}><MemoryRouter><Reports /></MemoryRouter></AuthContext.Provider>)
}

const report = { id: 'r1', org_id: 'o', project_id: 'p1', author_id: 'me', report_date: '2027-01-05', weather: null, work_done: 'Poured slab', issues_summary: null, projects: { name: 'Smith Residence' } }
const photo = (id: string, by: string) => ({ id, org_id: 'o', project_id: 'p1', report_id: 'r1', issue_id: null, storage_path: `o/p1/${id}.jpg`, uploaded_by: by })

beforeEach(() => {
  mock.reset()
  mock.tables.projects = [{ id: 'p1', name: 'Smith Residence', site_address: null }]
  mock.tables.team_directory = []
})

async function fillNewReport(files: File[]) {
  await userEvent.click(await screen.findByRole('button', { name: '+ New site report' }))
  await userEvent.selectOptions(screen.getByLabelText('Project'), 'p1')
  await userEvent.type(screen.getByLabelText('Work done today'), 'Set out frame')
  if (files.length) await userEvent.upload(document.querySelector('input[type=file]') as HTMLInputElement, files)
}

describe('uploading photos with a new report', () => {
  it('saves the report, then uploads each photo to <org>/<project>/ and records it', async () => {
    show()
    await fillNewReport([jpeg('a.jpg'), jpeg('b.jpg')])
    await userEvent.click(screen.getByRole('button', { name: 'Save report' }))
    await waitFor(() => expect(mock.calls.filter((c) => c.op === 'upload')).toHaveLength(2))
    const uploads = mock.calls.filter((c) => c.op === 'upload')
    for (const u of uploads) {
      expect(u).toMatchObject({ name: 'site-photos', args: { path: expect.stringMatching(/^o\/p1\/[0-9a-f-]{36}\.jpg$/), opts: { contentType: 'image/jpeg', upsert: false } } })
    }
    await waitFor(() => expect(mock.calls.filter((c) => c.op === 'insert' && c.table === 'photos')).toHaveLength(2))
    expect(mock.calls.find((c) => c.table === 'photos')).toMatchObject({
      args: { org_id: 'o', project_id: 'p1', report_id: 'new-site_reports', uploaded_by: 'me', content_type: 'image/jpeg', size_bytes: 1234 },
    })
  })

  it('keeps the report and says so if a photo fails to upload', async () => {
    mock.uploadError = { message: 'network' }
    show()
    await fillNewReport([jpeg('a.jpg')])
    await userEvent.click(screen.getByRole('button', { name: 'Save report' }))
    expect(await screen.findByRole('status')).toHaveTextContent('Report saved, but 1 photo(s) could not be uploaded')
    expect(mock.calls.some((c) => c.op === 'insert' && c.table === 'site_reports')).toBe(true)
    expect(mock.calls.some((c) => c.op === 'insert' && c.table === 'photos')).toBe(false)
  })

  it('removes the uploaded file if recording it fails (no orphans)', async () => {
    mock.insertErrors.photos = { code: '42501', message: 'denied' }
    show()
    await fillNewReport([jpeg('a.jpg')])
    await userEvent.click(screen.getByRole('button', { name: 'Save report' }))
    await waitFor(() => expect(mock.calls.some((c) => c.op === 'remove')).toBe(true))
    const uploaded = mock.calls.find((c) => c.op === 'upload')!.args as { path: string }
    expect(mock.calls.find((c) => c.op === 'remove')!.args).toEqual([uploaded.path])
  })

  it('refuses non-photos and more than 5 photos before anything is sent', async () => {
    show()
    await userEvent.click(await screen.findByRole('button', { name: '+ New site report' }))
    const input = document.querySelector('input[type=file]') as HTMLInputElement
    await userEvent.upload(input, new File(['x'], 'plan.pdf', { type: 'application/pdf' }), { applyAccept: false })
    expect(await screen.findByRole('alert')).toHaveTextContent('plan.pdf')
    await userEvent.upload(input, Array.from({ length: 6 }, (_, i) => jpeg(`p${i}.jpg`)))
    expect(screen.getByText('5 of 5')).toBeInTheDocument()
    expect(screen.getByRole('alert')).toHaveTextContent('up to 5 photos')
    expect(mock.calls).toEqual([])
  })
})

describe('viewing and deleting photos', () => {
  beforeEach(() => {
    mock.tables.site_reports = [report]
    mock.tables.photos = [photo('mine', 'me'), photo('theirs', 'sam')]
  })

  it('shows thumbnails from signed URLs (never public links)', async () => {
    show()
    const grid = await screen.findByRole('list', { name: 'Photos' })
    await waitFor(() => expect(grid.querySelectorAll('img')).toHaveLength(2))
    for (const img of Array.from(grid.querySelectorAll('img'))) expect(img.getAttribute('src')).toMatch(/^https:\/\/signed\.example\//)
  })

  it('staff can delete their own photo but not a colleague’s', async () => {
    show('staff')
    const grid = await screen.findByRole('list', { name: 'Photos' })
    await userEvent.click(within(grid).getByRole('button', { name: 'Open photo 2 of 2' }))
    expect(screen.queryByRole('button', { name: 'Delete photo' })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Close' }))
    await userEvent.click(within(grid).getByRole('button', { name: 'Open photo 1 of 2' }))
    await userEvent.click(screen.getByRole('button', { name: 'Delete photo' }))
    await waitFor(() => expect(mock.calls).toContainEqual({ op: 'remove', name: 'site-photos', args: ['o/p1/mine.jpg'] }))
    await waitFor(() => expect(mock.calls).toContainEqual({ op: 'delete', table: 'photos', args: { id: 'mine' } }))
  })

  it('a manager can delete anyone’s photo', async () => {
    show('supervisor')
    const grid = await screen.findByRole('list', { name: 'Photos' })
    await userEvent.click(within(grid).getByRole('button', { name: 'Open photo 2 of 2' }))
    expect(screen.getByRole('button', { name: 'Delete photo' })).toBeInTheDocument()
  })

  it('offers "Add photos" to the author, and stops at the limit', async () => {
    mock.tables.photos = Array.from({ length: 5 }, (_, i) => photo(`p${i}`, 'me'))
    show('staff')
    expect(await screen.findByText('Photo limit reached (5).')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Add photos' })).not.toBeInTheDocument()
  })

  it('does not offer "Add photos" on someone else’s report to staff', async () => {
    mock.tables.site_reports = [{ ...report, author_id: 'sam' }]
    show('staff')
    await screen.findByText('Poured slab')
    expect(screen.queryByRole('button', { name: 'Add photos' })).not.toBeInTheDocument()
  })
})
