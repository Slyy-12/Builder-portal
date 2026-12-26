import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Layout } from '../components/Layout'
import { supabase } from '../lib/supabase'
import type { Project } from '../lib/types'

// Phase 1 slice: read-only.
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
            <li key={p.id}>
              <Link to={`/client/projects/${p.id}`} className="block min-h-16 rounded border border-stone-300 bg-white p-4">
                <span className="block text-lg font-semibold">{p.name}</span>
                {p.site_address && <span className="block text-stone-600">{p.site_address}</span>}
                <span className="mt-1 block underline">View progress</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Layout>
  )
}
