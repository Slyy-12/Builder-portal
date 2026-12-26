import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../auth/context'
import { Layout } from '../components/Layout'
import { PhotoPicker } from '../components/PhotoPicker'
import { SeverityBadge } from '../components/SeverityBadge'
import { uploadPhotos } from '../lib/photos'
import { SEVERITIES, SEVERITY_LABEL, STATUSES, STATUS_LABEL, byUrgency } from '../lib/issues'
import { supabase } from '../lib/supabase'
import type { Issue, IssueStatus, Project } from '../lib/types'
import { useDirectory } from '../lib/useDirectory'

export function Issues() {
  const { user, membership } = useAuth()
  const { nameOf } = useDirectory()
  const [issues, setIssues] = useState<Issue[] | null>(null)
  const [projects, setProjects] = useState<Project[]>([])
  const [tab, setTab] = useState<IssueStatus>('open')
  const [adding, setAdding] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [files, setFiles] = useState<File[]>([])

  const load = useCallback(async () => {
    if (!supabase) return
    const [i, p] = await Promise.all([
      supabase.from('issues').select('*, projects(name)').order('created_at', { ascending: false }),
      supabase.from('projects').select('id, name, site_address').in('status', ['planning', 'active']).order('name'),
    ])
    setIssues((i.data ?? []) as unknown as Issue[])
    setProjects((p.data ?? []) as Project[])
  }, [])

  useEffect(() => {
    // oxlint-disable-next-line react/set-state-in-effect
    void load()
  }, [load])

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!supabase || !user || !membership) return
    const f = new FormData(e.currentTarget)
    const projectId = String(f.get('project'))
    const { data, error } = await supabase.from('issues').insert({
      org_id: membership.org_id, reporter_id: user.id, project_id: projectId, title: String(f.get('title')),
      description: String(f.get('description') || '') || null, severity: String(f.get('severity')),
    }).select('id').single()
    if (error || !data) {
      setError('Could not save the issue. Check that you chose a project and gave it a title.')
      return
    }
    setNotice(null)
    if (files.length > 0) {
      const { failed } = await uploadPhotos({ orgId: membership.org_id, projectId, userId: user.id, parent: { issue_id: data.id } }, files)
      if (failed) setNotice(`Issue saved, but ${failed} photo(s) could not be uploaded. Open the issue and add them again.`)
    }
    setFiles([])
    setError(null)
    setAdding(false)
    setTab('open')
    await load()
  }

  const counts = useMemo(() => Object.fromEntries(STATUSES.map((s) => [s, (issues ?? []).filter((i) => i.status === s).length])), [issues])
  const shown = byUrgency((issues ?? []).filter((i) => i.status === tab))

  return (
    <Layout title="Issues">
      {adding ? (
        <form onSubmit={(e) => void submit(e)} aria-label="Report an issue" className="mb-6 flex flex-col gap-3 rounded border border-stone-300 bg-white p-4">
          <label className="flex flex-col gap-1"><span className="font-medium">Project</span>
            <select name="project" required defaultValue="" className="min-h-14 rounded border border-stone-400 bg-white px-3 text-lg">
              <option value="" disabled>Choose a project…</option>
              {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select></label>
          <label className="flex flex-col gap-1"><span className="font-medium">What’s the problem?</span>
            <input name="title" required className="min-h-12 rounded border border-stone-400 px-3 text-lg" /></label>
          <label className="flex flex-col gap-1"><span className="font-medium">Details (optional)</span>
            <textarea name="description" rows={3} className="rounded border border-stone-400 p-3 text-lg" /></label>
          <label className="flex flex-col gap-1"><span className="font-medium">How serious?</span>
            <select name="severity" defaultValue="medium" className="min-h-12 rounded border border-stone-400 bg-white px-3 text-lg">
              {SEVERITIES.map((s) => <option key={s} value={s}>{SEVERITY_LABEL[s]}</option>)}
            </select></label>
          <PhotoPicker files={files} onChange={setFiles} />
          {error && <p role="alert" className="rounded bg-red-100 p-3 text-red-900">{error}</p>}
          <div className="flex gap-2">
            <button type="submit" className="min-h-14 flex-1 rounded bg-stone-900 text-lg font-semibold text-white">Report issue</button>
            <button type="button" onClick={() => setAdding(false)} className="min-h-14 rounded border border-stone-400 px-4">Cancel</button>
          </div>
        </form>
      ) : (
        <button onClick={() => setAdding(true)} className="mb-4 min-h-14 w-full rounded bg-amber-500 text-lg font-semibold text-stone-900">+ Report an issue</button>
      )}

      {notice && <p role="status" className="mb-4 rounded bg-amber-100 p-3 text-amber-900">{notice}</p>}
      <div role="tablist" aria-label="Issue status" className="mb-4 flex gap-1">
        {STATUSES.map((s) => (
          <button key={s} role="tab" aria-selected={tab === s} onClick={() => setTab(s)}
            className={`min-h-12 flex-1 rounded px-2 text-sm font-semibold ${tab === s ? 'bg-stone-900 text-white' : 'bg-stone-200'}`}>
            {STATUS_LABEL[s]} ({counts[s]})
          </button>
        ))}
      </div>

      {issues === null ? <p>Loading…</p> : shown.length === 0 ? <p className="text-stone-600">Nothing here.</p> : (
        <ul className="flex flex-col gap-3">
          {shown.map((i) => (
            <li key={i.id}>
              <Link to={`/staff/issues/${i.id}`} className="block min-h-16 rounded border border-stone-300 bg-white p-4">
                <span className="flex items-start justify-between gap-2">
                  <span className="text-lg font-semibold">{i.title}</span>
                  <SeverityBadge severity={i.severity} />
                </span>
                <span className="block text-sm text-stone-700">{i.projects?.name} · {nameOf(i.assigned_to)}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Layout>
  )
}
