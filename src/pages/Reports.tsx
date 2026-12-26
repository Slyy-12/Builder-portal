import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { useAuth } from '../auth/context'
import { AddPhotos } from '../components/AddPhotos'
import { Layout } from '../components/Layout'
import { PhotoGrid } from '../components/PhotoGrid'
import { PhotoPicker } from '../components/PhotoPicker'
import { WEATHER } from '../lib/issues'
import { uploadPhotos } from '../lib/photos'
import { MANAGER_ROLES } from '../lib/roles'
import { formatDay } from '../lib/stages'
import { supabase } from '../lib/supabase'
import { sydneyDay } from '../lib/time'
import type { Project, SiteReport } from '../lib/types'
import { useDirectory } from '../lib/useDirectory'
import { usePhotos } from '../lib/usePhotos'

export function Reports() {
  const { user, membership } = useAuth()
  const { nameOf } = useDirectory()
  const [reports, setReports] = useState<SiteReport[] | null>(null)
  const [projects, setProjects] = useState<Project[]>([])
  const [adding, setAdding] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [files, setFiles] = useState<File[]>([])
  const [today] = useState(() => sydneyDay(new Date()))

  const load = useCallback(async () => {
    if (!supabase) return
    const [r, p] = await Promise.all([
      supabase.from('site_reports').select('*, projects(name)').order('report_date', { ascending: false }).order('created_at', { ascending: false }).limit(30),
      supabase.from('projects').select('id, name, site_address').in('status', ['planning', 'active']).order('name'),
    ])
    setReports((r.data ?? []) as unknown as SiteReport[])
    setProjects((p.data ?? []) as Project[])
  }, [])

  useEffect(() => {
    // oxlint-disable-next-line react/set-state-in-effect
    void load()
  }, [load])

  const isManager = !!membership && MANAGER_ROLES.includes(membership.role)
  const photos = usePhotos('report_id', (reports ?? []).map((r) => r.id))

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!supabase || !user || !membership) return
    const f = new FormData(e.currentTarget)
    const projectId = String(f.get('project'))
    const { data, error } = await supabase.from('site_reports').insert({
      org_id: membership.org_id, author_id: user.id, project_id: projectId, report_date: String(f.get('date')),
      weather: String(f.get('weather') || '') || null, work_done: String(f.get('work_done')), issues_summary: String(f.get('issues_summary') || '') || null,
    }).select('id').single()
    if (error || !data) {
      setError('Could not save the report. Check that you chose a project and described the work.')
      return
    }
    setNotice(null)
    if (files.length > 0) {
      const { failed } = await uploadPhotos({ orgId: membership.org_id, projectId, userId: user.id, parent: { report_id: data.id } }, files)
      if (failed) setNotice(`Report saved, but ${failed} photo(s) could not be uploaded. Open the report and add them again.`)
    }
    setFiles([])
    setError(null)
    setAdding(false)
    await load()
  }

  return (
    <Layout title="Site reports">
      {adding ? (
        <form onSubmit={(e) => void submit(e)} aria-label="New site report" className="mb-6 flex flex-col gap-3 rounded border border-stone-300 bg-white p-4">
          <label className="flex flex-col gap-1"><span className="font-medium">Project</span>
            <select name="project" required defaultValue="" className="min-h-14 rounded border border-stone-400 bg-white px-3 text-lg">
              <option value="" disabled>Choose a project…</option>
              {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select></label>
          <div className="flex gap-3">
            <label className="flex flex-1 flex-col gap-1"><span className="font-medium">Date</span>
              <input name="date" type="date" required defaultValue={today} className="min-h-12 rounded border border-stone-400 px-2" /></label>
            <label className="flex flex-1 flex-col gap-1"><span className="font-medium">Weather</span>
              <select name="weather" defaultValue="" className="min-h-12 rounded border border-stone-400 bg-white px-2">
                <option value="">—</option>{WEATHER.map((w) => <option key={w}>{w}</option>)}
              </select></label>
          </div>
          <label className="flex flex-col gap-1"><span className="font-medium">Work done today</span>
            <textarea name="work_done" required rows={4} className="rounded border border-stone-400 p-3 text-lg" /></label>
          <label className="flex flex-col gap-1"><span className="font-medium">Problems or delays (optional)</span>
            <textarea name="issues_summary" rows={2} className="rounded border border-stone-400 p-3 text-lg" /></label>
          <PhotoPicker files={files} onChange={setFiles} />
          {error && <p role="alert" className="rounded bg-red-100 p-3 text-red-900">{error}</p>}
          <div className="flex gap-2">
            <button type="submit" className="min-h-14 flex-1 rounded bg-stone-900 text-lg font-semibold text-white">Save report</button>
            <button type="button" onClick={() => setAdding(false)} className="min-h-14 rounded border border-stone-400 px-4">Cancel</button>
          </div>
        </form>
      ) : (
        <button onClick={() => setAdding(true)} className="mb-6 min-h-14 w-full rounded bg-amber-500 text-lg font-semibold text-stone-900">+ New site report</button>
      )}

      {notice && <p role="status" className="mb-4 rounded bg-amber-100 p-3 text-amber-900">{notice}</p>}
      {reports === null ? <p>Loading…</p> : reports.length === 0 ? <p>No reports yet.</p> : (
        <ul className="flex flex-col gap-3">
          {reports.map((r) => (
            <li key={r.id} className="rounded border border-stone-300 bg-white p-4">
              <p className="font-semibold">{r.projects?.name ?? 'Project'}</p>
              <p className="text-sm text-stone-700">{formatDay(r.report_date)} · {nameOf(r.author_id)}{r.weather ? ` · ${r.weather}` : ''}</p>
              <p className="mt-2 whitespace-pre-wrap">{r.work_done}</p>
              {r.issues_summary && <p className="mt-2 whitespace-pre-wrap rounded bg-amber-50 p-2 text-sm"><strong>Problems:</strong> {r.issues_summary}</p>}
              <PhotoGrid photos={photos.byParent(r.id)} urls={photos.urls} onChanged={() => void photos.reload()}
                canDelete={(p) => isManager || p.uploaded_by === user?.id} />
              {user && membership && (isManager || r.author_id === user.id) && (
                <AddPhotos existing={photos.byParent(r.id).length} onDone={() => void photos.reload()}
                  target={{ orgId: r.org_id, projectId: r.project_id, userId: user.id, parent: { report_id: r.id } }} />
              )}
            </li>
          ))}
        </ul>
      )}
    </Layout>
  )
}
