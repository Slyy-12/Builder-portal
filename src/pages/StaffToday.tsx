import { useCallback, useEffect, useState } from 'react'
import { useAuth } from '../auth/context'
import { Layout } from '../components/Layout'
import { supabase } from '../lib/supabase'
import { formatDate, formatDuration, formatTime, sydneyDay } from '../lib/time'
import type { Project, Shift } from '../lib/types'

const OFFICE = 'office'

function friendly(error: { code?: string; message: string }): string {
  if (error.code === '23505') return 'You are already signed on.'
  if (error.code === 'P0002') return 'You are not signed on.'
  if (error.code === '42501') return 'Your account is not allowed to do that.'
  return 'Something went wrong. Please try again.'
}

export function StaffToday() {
  const { user, membership } = useAuth()
  const [projects, setProjects] = useState<Project[]>([])
  const [shifts, setShifts] = useState<Shift[]>([])
  const [site, setSite] = useState('')
  const [notes, setNotes] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [now, setNow] = useState(() => Date.now())

  const load = useCallback(async () => {
    if (!supabase || !user) return
    const [p, s] = await Promise.all([
      supabase.from('projects').select('id, name, site_address').in('status', ['planning', 'active']).order('name'),
      supabase.from('timesheets').select('*, projects(name)').eq('user_id', user.id).order('sign_on_at', { ascending: false }).limit(20),
    ])
    setProjects((p.data ?? []) as Project[])
    setShifts((s.data ?? []) as unknown as Shift[])
  }, [user])

  // Loads from the server; state is set after the fetch returns, not synchronously.
  useEffect(() => {
    // oxlint-disable-next-line react/set-state-in-effect
    void load()
  }, [load])

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30_000)
    return () => clearInterval(t)
  }, [])

  const open = shifts.find((s) => s.sign_off_at === null) ?? null
  const today = sydneyDay(new Date(now))
  const todays = shifts.filter((s) => sydneyDay(s.sign_on_at) === today && s.sign_off_at !== null)

  async function signOn() {
    if (!supabase || !membership || !site) return
    setBusy(true)
    setError(null)
    const { error } = await supabase.rpc('sign_on', {
      p_org: membership.org_id,
      p_project: site === OFFICE ? null : site,
      p_notes: notes || null,
    })
    if (error) setError(friendly(error))
    else setNotes('')
    await load()
    setBusy(false)
  }

  async function signOff() {
    if (!supabase) return
    setBusy(true)
    setError(null)
    const { error } = await supabase.rpc('sign_off', { p_notes: notes || null })
    if (error) setError(friendly(error))
    else setNotes('')
    await load()
    setBusy(false)
  }

  return (
    <Layout title="Today">
      {open ? (
        <section aria-label="Current shift" className="mb-6 rounded-lg bg-emerald-100 p-4">
          <p className="text-lg font-semibold">You are signed on</p>
          <p>
            {open.projects?.name ?? 'Office / other'} since {formatTime(open.sign_on_at)}
            {' '}({formatDuration(now - new Date(open.sign_on_at).getTime())})
          </p>
          <label className="mt-3 flex flex-col gap-1">
            <span className="font-medium">Notes (optional)</span>
            <input value={notes} onChange={(e) => setNotes(e.target.value)} className="min-h-12 rounded border border-stone-400 px-3 text-lg" />
          </label>
          <button onClick={() => void signOff()} disabled={busy}
            className="mt-4 min-h-20 w-full rounded-lg bg-red-700 text-2xl font-bold text-white disabled:opacity-50">
            Sign off
          </button>
        </section>
      ) : (
        <section aria-label="Sign on" className="mb-6 rounded-lg bg-white p-4 shadow-sm">
          <label className="flex flex-col gap-1">
            <span className="font-medium">Where are you working today?</span>
            <select value={site} onChange={(e) => setSite(e.target.value)} className="min-h-14 rounded border border-stone-400 bg-white px-3 text-lg">
              <option value="">Choose a site…</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
              <option value={OFFICE}>Office / other</option>
            </select>
          </label>
          <label className="mt-3 flex flex-col gap-1">
            <span className="font-medium">Notes (optional)</span>
            <input value={notes} onChange={(e) => setNotes(e.target.value)} className="min-h-12 rounded border border-stone-400 px-3 text-lg" />
          </label>
          <button onClick={() => void signOn()} disabled={busy || !site}
            className="mt-4 min-h-20 w-full rounded-lg bg-emerald-700 text-2xl font-bold text-white disabled:opacity-40">
            Sign on
          </button>
          {!site && <p className="mt-2 text-sm text-stone-600">Choose a site to sign on.</p>}
        </section>
      )}
      {error && <p role="alert" className="mb-4 rounded bg-red-100 p-3 text-red-900">{error}</p>}

      <h2 className="mb-2 text-lg font-semibold">Earlier today</h2>
      {todays.length === 0 ? (
        <p className="text-stone-600">No finished shifts yet.</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {todays.map((s) => (
            <li key={s.id} className="rounded border border-stone-300 bg-white p-3">
              <p className="font-medium">{s.projects?.name ?? 'Office / other'}</p>
              <p className="text-sm text-stone-600">
                {formatDate(s.sign_on_at)}, {formatTime(s.sign_on_at)} to {formatTime(s.sign_off_at!)}
                {' '}({formatDuration(new Date(s.sign_off_at!).getTime() - new Date(s.sign_on_at).getTime())})
              </p>
            </li>
          ))}
        </ul>
      )}
    </Layout>
  )
}
