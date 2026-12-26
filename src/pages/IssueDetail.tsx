import { useCallback, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useAuth } from '../auth/context'
import { AddPhotos } from '../components/AddPhotos'
import { Layout } from '../components/Layout'
import { PhotoGrid } from '../components/PhotoGrid'
import { SeverityBadge } from '../components/SeverityBadge'
import { STATUSES, STATUS_LABEL } from '../lib/issues'
import { MANAGER_ROLES } from '../lib/roles'
import { supabase } from '../lib/supabase'
import { formatDate, formatTime } from '../lib/time'
import type { Issue, IssueStatus } from '../lib/types'
import { useDirectory } from '../lib/useDirectory'
import { usePhotos } from '../lib/usePhotos'

export function IssueDetail() {
  const { id } = useParams()
  const { user, membership } = useAuth()
  const { people, nameOf } = useDirectory()
  const isManager = !!membership && MANAGER_ROLES.includes(membership.role)
  const [issue, setIssue] = useState<Issue | null | undefined>(undefined)
  const [error, setError] = useState<string | null>(null)
  const photos = usePhotos('issue_id', id ? [id] : [])

  const load = useCallback(async () => {
    if (!supabase || !id) return
    const { data } = await supabase.from('issues').select('*, projects(name)').eq('id', id).maybeSingle()
    setIssue((data as unknown as Issue | null) ?? null)
  }, [id])

  useEffect(() => {
    // oxlint-disable-next-line react/set-state-in-effect
    void load()
  }, [load])

  async function setStatus(status: IssueStatus) {
    if (!supabase || !issue) return
    const { error } = await supabase.rpc('set_issue_status', { p_id: issue.id, p_status: status })
    setError(error ? 'You can’t change this issue.' : null)
    await load()
  }

  async function assign(userId: string) {
    if (!supabase || !issue) return
    const { error } = await supabase.rpc('assign_issue', { p_id: issue.id, p_user: userId || null })
    setError(error ? 'Could not assign this issue.' : null)
    await load()
  }

  if (issue === undefined) return <Layout title="Issue"><p>Loading…</p></Layout>
  if (issue === null) return <Layout title="Issue not found"><Link to="/staff/issues" className="underline">Back to issues</Link></Layout>

  const canMove = isManager || issue.assigned_to === user?.id
  const canAddPhotos = isManager || issue.assigned_to === user?.id || issue.reporter_id === user?.id

  return (
    <Layout title={issue.title}>
      <Link to="/staff/issues" className="mb-3 inline-block min-h-11 py-2 underline">← All issues</Link>
      <p className="mb-2 flex flex-wrap items-center gap-2">
        <SeverityBadge severity={issue.severity} />
        <span className="rounded-full bg-stone-200 px-2 py-1 text-sm font-semibold">{STATUS_LABEL[issue.status]}</span>
      </p>
      <p className="text-stone-700">{issue.projects?.name}</p>
      <p className="text-sm text-stone-700">Reported by {nameOf(issue.reporter_id)} on {formatDate(issue.created_at)}, {formatTime(issue.created_at)}</p>
      {issue.description && <p className="mt-3 whitespace-pre-wrap">{issue.description}</p>}
      {issue.resolved_at && <p className="mt-2 text-sm text-emerald-800">Resolved {formatDate(issue.resolved_at)}, {formatTime(issue.resolved_at)}</p>}
      <PhotoGrid photos={photos.byParent(issue.id)} urls={photos.urls} onChanged={() => void photos.reload()}
        canDelete={(p) => isManager || p.uploaded_by === user?.id} />
      {user && canAddPhotos && (
        <AddPhotos existing={photos.byParent(issue.id).length} onDone={() => void photos.reload()}
          target={{ orgId: issue.org_id, projectId: issue.project_id, userId: user.id, parent: { issue_id: issue.id } }} />
      )}
      {error && <p role="alert" className="mt-3 rounded bg-red-100 p-3 text-red-900">{error}</p>}

      <p className="mt-4"><span className="font-medium">Assigned to:</span> {nameOf(issue.assigned_to)}</p>
      {isManager && (
        <label className="mt-2 flex flex-col gap-1"><span className="font-medium">Assign to</span>
          <select value={issue.assigned_to ?? ''} onChange={(e) => void assign(e.target.value)} className="min-h-12 rounded border border-stone-400 bg-white px-3 text-lg">
            <option value="">Unassigned</option>
            {people.map((p) => <option key={p.user_id} value={p.user_id}>{p.full_name || 'Unnamed'}</option>)}
          </select></label>
      )}
      {canMove && (
        <div className="mt-4 flex gap-2" role="group" aria-label="Change status">
          {STATUSES.filter((s) => s !== issue.status).map((s) => (
            <button key={s} onClick={() => void setStatus(s)} className="min-h-14 flex-1 rounded bg-stone-900 font-semibold text-white">
              {s === 'resolved' ? 'Mark resolved' : s === 'in_progress' ? 'Start work' : 'Reopen'}
            </button>
          ))}
        </div>
      )}
    </Layout>
  )
}
