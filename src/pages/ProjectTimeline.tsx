import { useCallback, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useAuth } from '../auth/context'
import { Layout } from '../components/Layout'
import { StatusBadge } from '../components/StatusBadge'
import { MANAGER_ROLES } from '../lib/roles'
import { formatDay, stageState, worstStatus } from '../lib/stages'
import { supabase } from '../lib/supabase'
import { sydneyDay } from '../lib/time'
import type { ProjectDetail, Stage } from '../lib/types'

export function ProjectTimeline() {
  const { id } = useParams()
  const { membership } = useAuth()
  const isManager = !!membership && MANAGER_ROLES.includes(membership.role)
  const backTo = membership?.role === 'client' ? '/client' : '/staff/projects'
  const [project, setProject] = useState<ProjectDetail | null | undefined>(undefined)
  const [stages, setStages] = useState<Stage[]>([])
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    if (!supabase || !id) return
    const [p, s] = await Promise.all([
      supabase.from('projects').select('id, name, site_address, start_date, target_end, status').eq('id', id).maybeSingle(),
      supabase.from('project_stages_status').select('*').eq('project_id', id).order('position'),
    ])
    setProject((p.data as ProjectDetail | null) ?? null)
    setStages((s.data ?? []) as Stage[])
  }, [id])

  useEffect(() => {
    // oxlint-disable-next-line react/set-state-in-effect
    void load()
  }, [load])

  async function patch(stage: Stage, changes: Partial<Stage>) {
    if (!supabase) return
    const { error } = await supabase.from('project_stages').update(changes).eq('id', stage.id)
    setError(error ? 'Could not save that change. Check the dates.' : null)
    await load()
  }

  async function addDefaults() {
    if (!supabase || !id) return
    const { error } = await supabase.rpc('apply_stage_templates', { p_project: id })
    setError(error ? 'Could not add the default stages.' : null)
    await load()
  }

  if (project === undefined) return <Layout title="Project"><p>Loading…</p></Layout>
  if (project === null) {
    return <Layout title="Project not found"><Link to={backTo} className="underline">Back</Link></Layout>
  }

  const health = worstStatus(stages)

  return (
    <Layout title={project.name}>
      <Link to={backTo} className="mb-3 inline-block min-h-11 py-2 underline">← All projects</Link>
      {project.site_address && <p className="text-stone-700">{project.site_address}</p>}
      {project.target_end && <p className="text-stone-700">Target finish: {formatDay(project.target_end)}</p>}
      {health && <p className="mt-2"><StatusBadge status={health} /></p>}
      {error && <p role="alert" className="mt-3 rounded bg-red-100 p-3 text-red-900">{error}</p>}

      {stages.length === 0 ? (
        <div className="mt-6">
          <p className="text-stone-700">No stages yet.</p>
          {isManager && (
            <button onClick={() => void addDefaults()} className="mt-3 min-h-14 w-full rounded bg-stone-900 text-lg font-semibold text-white">
              Add default stages
            </button>
          )}
        </div>
      ) : (
        <ol className="mt-6 flex flex-col gap-3">
          {stages.map((s) => {
            const state = stageState(s)
            return (
              <li key={s.id} className="rounded border border-stone-300 bg-white p-4">
                <div className="flex items-start justify-between gap-2">
                  <p className="text-lg font-semibold">{s.name}</p>
                  <StatusBadge status={s.status} />
                </div>
                <p className="text-sm text-stone-700">Planned: {formatDay(s.planned_start)} to {formatDay(s.planned_end)}</p>
                <p className="text-sm text-stone-700">
                  {state === 'done' && `Finished ${formatDay(s.actual_end!)}`}
                  {state === 'in_progress' && `Started ${formatDay(s.actual_start!)}`}
                  {state === 'not_started' && 'Not started'}
                </p>
                {isManager && (
                  <div className="mt-3 flex flex-wrap items-end gap-2">
                    <label className="flex flex-col text-sm">Planned start
                      <input type="date" defaultValue={s.planned_start} onChange={(e) => e.target.value && void patch(s, { planned_start: e.target.value })}
                        className="min-h-11 rounded border border-stone-400 px-2" /></label>
                    <label className="flex flex-col text-sm">Planned end
                      <input type="date" defaultValue={s.planned_end} onChange={(e) => e.target.value && void patch(s, { planned_end: e.target.value })}
                        className="min-h-11 rounded border border-stone-400 px-2" /></label>
                    {state === 'not_started' && (
                      <button onClick={() => void patch(s, { actual_start: sydneyDay(new Date()) })} className="min-h-11 rounded bg-stone-800 px-4 text-white">Start today</button>
                    )}
                    {state !== 'done' && (
                      <button onClick={() => void patch(s, { actual_start: s.actual_start ?? sydneyDay(new Date()), actual_end: sydneyDay(new Date()) })}
                        className="min-h-11 rounded bg-emerald-700 px-4 text-white">Finish today</button>
                    )}
                    {state === 'done' && (
                      <button onClick={() => void patch(s, { actual_end: null })} className="min-h-11 rounded border border-stone-400 px-4">Reopen</button>
                    )}
                  </div>
                )}
              </li>
            )
          })}
        </ol>
      )}
    </Layout>
  )
}
