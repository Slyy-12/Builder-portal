import { useEffect, useState } from 'react'
import { Layout } from '../components/Layout'
import { supabase } from '../lib/supabase'
import type { Project } from '../lib/types'

// Phase 1 slice: read-only. The stage timeline arrives in the next milestone.
export function ClientHome() {
  const [projects, setProjects] = useState<Project[] | null>(null)
  useEffect(() => {
    supabase?.from('projects').select('id, name, site_address').order('name').then(({ data }) => setProjects((data ?? []) as Project[]))
  }, [])
  return (
    <Layout title="Your project">
      {projects === null ? <p>Loading…</p> : projects.length === 0 ? (
        <p>No project is linked to your account yet.</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {projects.map((p) => (
            <li key={p.id} className="rounded border border-stone-300 bg-white p-4">
              <p className="text-lg font-semibold">{p.name}</p>
              {p.site_address && <p className="text-stone-600">{p.site_address}</p>}
            </li>
          ))}
        </ul>
      )}
    </Layout>
  )
}
