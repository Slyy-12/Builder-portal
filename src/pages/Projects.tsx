import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../auth/context'
import { Layout } from '../components/Layout'
import { StatusBadge } from '../components/StatusBadge'
import { MANAGER_ROLES } from '../lib/roles'
import { worstStatus } from '../lib/stages'
import { supabase } from '../lib/supabase'
import type { ProjectDetail, Stage } from '../lib/types'

export function Projects() {
  const { membership } = useAuth()
  const isManager = !!membership && MANAGER_ROLES.includes(membership.role)
  const [projects, setProjects] = useState<ProjectDetail[] | null>(null)
  const [stages, setStages] = useState<Pick<Stage, 'project_id' | 'status'>[]>([])
  const [adding, setAdding] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    if (!supabase) return
    const [p, s] = await Promise.all([
      supabase.from('projects').select('id, name, site_address, start_date, target_end, status').order('name'),
      supabase.from('project_stages_status').select('project_id, status'),
    ])
    setProjects((p.data ?? []) as ProjectDetail[])
    setStages((s.data ?? []) as Pick<Stage, 'project_id' | 'status'>[])
  }, [])

  useEffect(() => {
    // oxlint-disable-next-line react/set-state-in-effect
    void load()
  }, [load])

  async function create(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!supabase || !membership) return
    const f = new FormData(e.currentTarget)
    const { error } = await supabase.from('projects').insert({
      org_id: membership.org_id,
      name: String(f.get('name')),
      site_address: String(f.get('site_address') || '') || null,
      start_date: String(f.get('start_date') || '') || null,
      target_end: String(f.get('target_end') || '') || null,
      status: 'active',
    })
    if (error) {
      setError('Could not create the project. Check the dates.')
      return
    }
    setError(null)
    setAdding(false)
    await load()
  }

  return (
    <Layout title="Projects">
      {projects === null ? <p>Loading…</p> : projects.length === 0 ? <p>No projects yet.</p> : (
        <ul className="flex flex-col gap-3">
          {projects.map((p) => {
            const health = worstStatus(stages.filter((s) => s.project_id === p.id))
            return (
              <li key={p.id}>
                <Link to={`/staff/projects/${p.id}`} className="flex min-h-16 items-center justify-between gap-2 rounded border border-stone-300 bg-white p-4">
                  <span>
                    <span className="block text-lg font-semibold">{p.name}</span>
                    {p.site_address && <span className="block text-stone-600">{p.site_address}</span>}
                  </span>
                  {health ? <StatusBadge status={health} /> : <span className="text-sm text-stone-600">No stages</span>}
                </Link>
              </li>
            )
          })}
        </ul>
      )}
      {isManager && (
        <div className="mt-6">
          {adding ? (
            <form onSubmit={create} className="flex flex-col gap-3 rounded border border-stone-300 bg-white p-4">
              <label className="flex flex-col gap-1"><span className="font-medium">Project name</span>
                <input name="name" required className="min-h-12 rounded border border-stone-400 px-3 text-lg" /></label>
              <label className="flex flex-col gap-1"><span className="font-medium">Site address</span>
                <input name="site_address" className="min-h-12 rounded border border-stone-400 px-3 text-lg" /></label>
              <label className="flex flex-col gap-1"><span className="font-medium">Start date</span>
                <input name="start_date" type="date" className="min-h-12 rounded border border-stone-400 px-3 text-lg" /></label>
              <label className="flex flex-col gap-1"><span className="font-medium">Target finish</span>
                <input name="target_end" type="date" className="min-h-12 rounded border border-stone-400 px-3 text-lg" /></label>
              {error && <p role="alert" className="rounded bg-red-100 p-3 text-red-900">{error}</p>}
              <div className="flex gap-2">
                <button type="submit" className="min-h-12 flex-1 rounded bg-stone-900 font-semibold text-white">Create project</button>
                <button type="button" onClick={() => setAdding(false)} className="min-h-12 rounded border border-stone-400 px-4">Cancel</button>
              </div>
            </form>
          ) : (
            <button onClick={() => setAdding(true)} className="min-h-14 w-full rounded border-2 border-dashed border-stone-400 text-lg">
              + New project
            </button>
          )}
        </div>
      )}
    </Layout>
  )
}
