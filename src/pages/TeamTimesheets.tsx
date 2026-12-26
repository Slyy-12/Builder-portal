import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Layout } from '../components/Layout'
import { downloadCsv, toCsv } from '../lib/csv'
import { formatHours, shiftHours } from '../lib/hours'
import { supabase } from '../lib/supabase'
import { addDays, formatDate, formatTime, fromSydneyInput, sydneyDay, sydneyDayStart, toSydneyInput } from '../lib/time'
import type { Shift } from '../lib/types'

export function TeamTimesheets() {
  const [to, setTo] = useState(() => sydneyDay(new Date()))
  const [from, setFrom] = useState(() => addDays(sydneyDay(new Date()), -6))
  const [shifts, setShifts] = useState<Shift[] | null>(null)
  const [names, setNames] = useState<Record<string, string>>({})
  const [editing, setEditing] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    if (!supabase) return
    const [t, p] = await Promise.all([
      supabase.from('timesheets').select('*, projects(name)')
        .gte('sign_on_at', sydneyDayStart(from)).lt('sign_on_at', sydneyDayStart(addDays(to, 1))).order('sign_on_at', { ascending: false }),
      supabase.from('profiles').select('id, full_name'),
    ])
    setShifts((t.data ?? []) as unknown as Shift[])
    setNames(Object.fromEntries(((p.data ?? []) as { id: string; full_name: string }[]).map((x) => [x.id, x.full_name || 'Unnamed'])))
  }, [from, to])

  useEffect(() => {
    // oxlint-disable-next-line react/set-state-in-effect
    void load()
  }, [load])

  async function save(e: FormEvent<HTMLFormElement>, s: Shift) {
    e.preventDefault()
    if (!supabase) return
    const f = new FormData(e.currentTarget)
    const off = String(f.get('off') || '')
    const { error } = await supabase.from('timesheets').update({
      sign_on_at: fromSydneyInput(String(f.get('on'))),
      sign_off_at: off ? fromSydneyInput(off) : null,
      notes: String(f.get('notes') || '') || null,
    }).eq('id', s.id)
    if (error) {
      setError(error.code === '23514' ? 'Sign-off must be after sign-on.' : error.code === '23505' ? 'That person already has another open shift.' : 'Could not save the correction.')
      return
    }
    setError(null)
    setEditing(null)
    await load()
  }

  function exportCsv() {
    const rows = (shifts ?? []).map((s) => [
      sydneyDay(s.sign_on_at), names[s.user_id] ?? 'Unnamed', s.projects?.name ?? 'Office / other',
      formatTime(s.sign_on_at), s.sign_off_at ? formatTime(s.sign_off_at) : '', shiftHours(s),
    ])
    downloadCsv(`rocksalt-hours_${from}_to_${to}.csv`, toCsv(['Date', 'Person', 'Site', 'Sign on', 'Sign off', 'Hours'], rows))
  }

  const perPerson = new Map<string, number>()
  for (const s of shifts ?? []) perPerson.set(s.user_id, (perPerson.get(s.user_id) ?? 0) + shiftHours(s))

  return (
    <Layout title="Team timesheets">
      <div className="mb-4 flex flex-wrap items-end gap-3">
        <label className="flex flex-col text-sm">From
          <input type="date" value={from} max={to} onChange={(e) => e.target.value && setFrom(e.target.value)} className="min-h-12 rounded border border-stone-400 px-2" /></label>
        <label className="flex flex-col text-sm">To
          <input type="date" value={to} min={from} onChange={(e) => e.target.value && setTo(e.target.value)} className="min-h-12 rounded border border-stone-400 px-2" /></label>
        <button onClick={exportCsv} disabled={!shifts?.length} className="min-h-12 rounded bg-stone-900 px-4 font-semibold text-white disabled:opacity-40">
          Export hours (CSV)
        </button>
      </div>
      {error && <p role="alert" className="mb-3 rounded bg-red-100 p-3 text-red-900">{error}</p>}

      {shifts === null ? <p>Loading…</p> : shifts.length === 0 ? <p>No shifts in this period.</p> : (
        <>
          <ul className="mb-4 flex flex-wrap gap-2 text-sm">
            {[...perPerson.entries()].map(([id, h]) => (
              <li key={id} className="rounded-full bg-stone-200 px-3 py-1">{names[id] ?? 'Unnamed'}: {formatHours(h)}</li>
            ))}
          </ul>
          <ul className="flex flex-col gap-3">
            {shifts.map((s) => (
              <li key={s.id} className="rounded border border-stone-300 bg-white p-3">
                <p className="font-semibold">{names[s.user_id] ?? 'Unnamed'} · {s.projects?.name ?? 'Office / other'}</p>
                <p className="text-sm text-stone-700">
                  {formatDate(s.sign_on_at)}, {formatTime(s.sign_on_at)} to {s.sign_off_at ? formatTime(s.sign_off_at) : 'open'} ({formatHours(shiftHours(s))})
                </p>
                {s.notes && <p className="text-sm text-stone-600">Note: {s.notes}</p>}
                {editing === s.id ? (
                  <form onSubmit={(e) => void save(e, s)} className="mt-3 flex flex-col gap-2">
                    <label className="flex flex-col text-sm">Sign on (Sydney time)
                      <input name="on" type="datetime-local" required defaultValue={toSydneyInput(s.sign_on_at)} className="min-h-12 rounded border border-stone-400 px-2" /></label>
                    <label className="flex flex-col text-sm">Sign off (blank = still open)
                      <input name="off" type="datetime-local" defaultValue={s.sign_off_at ? toSydneyInput(s.sign_off_at) : ''} className="min-h-12 rounded border border-stone-400 px-2" /></label>
                    <label className="flex flex-col text-sm">Note
                      <input name="notes" defaultValue={s.notes ?? ''} className="min-h-12 rounded border border-stone-400 px-2" /></label>
                    <p className="text-sm text-stone-600">Corrections are recorded in the audit log.</p>
                    <div className="flex gap-2">
                      <button type="submit" className="min-h-12 flex-1 rounded bg-stone-900 font-semibold text-white">Save correction</button>
                      <button type="button" onClick={() => setEditing(null)} className="min-h-12 rounded border border-stone-400 px-4">Cancel</button>
                    </div>
                  </form>
                ) : (
                  <button onClick={() => setEditing(s.id)} className="mt-2 min-h-11 rounded border border-stone-400 px-4">Correct</button>
                )}
              </li>
            ))}
          </ul>
        </>
      )}
    </Layout>
  )
}
