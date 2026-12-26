import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { useAuth } from '../auth/context'
import { Layout } from '../components/Layout'
import { formatDay } from '../lib/stages'
import { MANAGER_ROLES } from '../lib/roles'
import { supabase } from '../lib/supabase'
import { sydneyDay } from '../lib/time'
import type { LeaveRequest } from '../lib/types'

const TYPES: [LeaveRequest['type'], string][] = [
  ['annual', 'Annual leave'], ['sick', 'Sick leave'], ['personal', 'Personal leave'], ['unpaid', 'Unpaid leave'], ['time_off', 'Time off in lieu'],
]
const typeLabel = (t: string) => TYPES.find(([k]) => k === t)?.[1] ?? t
const STATUS_STYLE = { pending: 'bg-amber-100 text-amber-900', approved: 'bg-emerald-100 text-emerald-900', declined: 'bg-red-100 text-red-900' }

function range(r: LeaveRequest) {
  return r.start_date === r.end_date ? formatDay(r.start_date) : `${formatDay(r.start_date)} to ${formatDay(r.end_date)}`
}

export function Leave() {
  const { user, membership } = useAuth()
  const isManager = !!membership && MANAGER_ROLES.includes(membership.role)
  const [requests, setRequests] = useState<LeaveRequest[] | null>(null)
  const [names, setNames] = useState<Record<string, string>>({})
  const [error, setError] = useState<string | null>(null)
  const [today] = useState(() => sydneyDay(new Date()))

  const load = useCallback(async () => {
    if (!supabase) return
    const [r, p] = await Promise.all([
      supabase.from('leave_requests').select('*').order('start_date', { ascending: false }),
      isManager ? supabase.from('profiles').select('id, full_name') : Promise.resolve({ data: [] }),
    ])
    setRequests((r.data ?? []) as LeaveRequest[])
    setNames(Object.fromEntries(((p.data ?? []) as { id: string; full_name: string }[]).map((x) => [x.id, x.full_name || 'Unnamed'])))
  }, [isManager])

  useEffect(() => {
    // oxlint-disable-next-line react/set-state-in-effect
    void load()
  }, [load])

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!supabase || !user || !membership) return
    const form = e.currentTarget
    const f = new FormData(form)
    const { error } = await supabase.from('leave_requests').insert({
      org_id: membership.org_id, user_id: user.id, type: String(f.get('type')),
      start_date: String(f.get('start')), end_date: String(f.get('end')), reason: String(f.get('reason') || '') || null,
    })
    setError(error ? (error.code === '23514' ? 'The end date can’t be before the start date.' : 'Could not send the request.') : null)
    if (!error) form.reset()
    await load()
  }

  async function withdraw(id: string) {
    await supabase?.from('leave_requests').delete().eq('id', id)
    await load()
  }

  async function decide(id: string, approve: boolean) {
    if (!supabase) return
    const { error } = await supabase.rpc('decide_leave', { p_id: id, p_approve: approve })
    setError(error ? (error.code === 'P0001' ? 'That request was already decided.' : 'You can’t decide that request.') : null)
    await load()
  }

  const mine = (requests ?? []).filter((r) => r.user_id === user?.id)
  const toDecide = (requests ?? []).filter((r) => r.status === 'pending' && (r.user_id !== user?.id || membership?.role === 'owner'))

  return (
    <Layout title="Leave">
      {isManager && toDecide.length > 0 && (
        <section aria-label="Needs approval" className="mb-6">
          <h2 className="mb-2 text-lg font-semibold">Needs approval</h2>
          <ul className="flex flex-col gap-3">
            {toDecide.map((r) => (
              <li key={r.id} className="rounded border border-amber-400 bg-white p-3">
                <p className="font-semibold">{names[r.user_id] ?? 'Unnamed'}: {typeLabel(r.type)}</p>
                <p className="text-sm text-stone-700">{range(r)}</p>
                {r.reason && <p className="text-sm text-stone-600">{r.reason}</p>}
                <div className="mt-2 flex gap-2">
                  <button onClick={() => void decide(r.id, true)} className="min-h-12 flex-1 rounded bg-emerald-700 font-semibold text-white">Approve</button>
                  <button onClick={() => void decide(r.id, false)} className="min-h-12 flex-1 rounded bg-red-700 font-semibold text-white">Decline</button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
      {error && <p role="alert" className="mb-4 rounded bg-red-100 p-3 text-red-900">{error}</p>}

      <form onSubmit={(e) => void submit(e)} className="mb-6 flex flex-col gap-3 rounded border border-stone-300 bg-white p-4" aria-label="Request leave">
        <h2 className="text-lg font-semibold">Request leave</h2>
        <label className="flex flex-col gap-1"><span className="font-medium">Type</span>
          <select name="type" className="min-h-12 rounded border border-stone-400 bg-white px-3 text-lg">
            {TYPES.map(([k, label]) => <option key={k} value={k}>{label}</option>)}
          </select></label>
        <div className="flex gap-3">
          <label className="flex flex-1 flex-col gap-1"><span className="font-medium">From</span>
            <input name="start" type="date" required defaultValue={today} className="min-h-12 rounded border border-stone-400 px-2" /></label>
          <label className="flex flex-1 flex-col gap-1"><span className="font-medium">To</span>
            <input name="end" type="date" required defaultValue={today} className="min-h-12 rounded border border-stone-400 px-2" /></label>
        </div>
        <label className="flex flex-col gap-1"><span className="font-medium">Reason (optional)</span>
          <input name="reason" className="min-h-12 rounded border border-stone-400 px-3 text-lg" /></label>
        <button type="submit" className="min-h-14 rounded bg-stone-900 text-lg font-semibold text-white">Send request</button>
      </form>

      <h2 className="mb-2 text-lg font-semibold">My requests</h2>
      {requests === null ? <p>Loading…</p> : mine.length === 0 ? <p className="text-stone-600">No requests yet.</p> : (
        <ul className="flex flex-col gap-3">
          {mine.map((r) => (
            <li key={r.id} className="rounded border border-stone-300 bg-white p-3">
              <div className="flex items-start justify-between gap-2">
                <p className="font-semibold">{typeLabel(r.type)}</p>
                <span className={`rounded-full px-2 py-1 text-sm font-semibold ${STATUS_STYLE[r.status]}`}>
                  {r.status === 'pending' ? 'Pending' : r.status === 'approved' ? 'Approved' : 'Declined'}
                </span>
              </div>
              <p className="text-sm text-stone-700">{range(r)}</p>
              {r.status === 'pending' && (
                <button onClick={() => void withdraw(r.id)} className="mt-2 min-h-11 rounded border border-stone-400 px-4">Withdraw</button>
              )}
            </li>
          ))}
        </ul>
      )}
    </Layout>
  )
}
