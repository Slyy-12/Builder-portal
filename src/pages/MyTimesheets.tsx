import { useEffect, useMemo, useState } from 'react'
import { useAuth } from '../auth/context'
import { Layout } from '../components/Layout'
import { formatHours, shiftHours } from '../lib/hours'
import { supabase } from '../lib/supabase'
import { addDays, formatDate, formatTime, sydneyDay, sydneyDayStart } from '../lib/time'
import type { Shift } from '../lib/types'

const DAYS = 14

export function MyTimesheets() {
  const { user } = useAuth()
  const [shifts, setShifts] = useState<Shift[] | null>(null)

  useEffect(() => {
    if (!supabase || !user) return
    const since = sydneyDayStart(addDays(sydneyDay(new Date()), -(DAYS - 1)))
    supabase.from('timesheets').select('*, projects(name)').eq('user_id', user.id).gte('sign_on_at', since).order('sign_on_at', { ascending: false })
      .then(({ data }) => setShifts((data ?? []) as unknown as Shift[]))
  }, [user])

  const days = useMemo(() => {
    const byDay = new Map<string, Shift[]>()
    for (const s of shifts ?? []) {
      const k = sydneyDay(s.sign_on_at)
      byDay.set(k, [...(byDay.get(k) ?? []), s])
    }
    return [...byDay.entries()]
  }, [shifts])
  const total = (shifts ?? []).reduce((sum, s) => sum + shiftHours(s), 0)

  return (
    <Layout title="My timesheets">
      {shifts === null ? <p>Loading…</p> : shifts.length === 0 ? <p>No shifts in the last {DAYS} days.</p> : (
        <>
          <p className="mb-4 text-lg">Last {DAYS} days: <strong>{formatHours(total)}</strong></p>
          <ul className="flex flex-col gap-4">
            {days.map(([day, list]) => (
              <li key={day} className="rounded border border-stone-300 bg-white p-3">
                <p className="flex justify-between font-semibold">
                  <span>{formatDate(list[0].sign_on_at)}</span>
                  <span>{formatHours(list.reduce((a, s) => a + shiftHours(s), 0))}</span>
                </p>
                <ul className="mt-2 flex flex-col gap-1 text-sm text-stone-700">
                  {list.map((s) => (
                    <li key={s.id}>
                      {s.projects?.name ?? 'Office / other'}: {formatTime(s.sign_on_at)} to {s.sign_off_at ? formatTime(s.sign_off_at) : 'now (in progress)'}
                      {' '}({formatHours(shiftHours(s))})
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        </>
      )}
    </Layout>
  )
}
