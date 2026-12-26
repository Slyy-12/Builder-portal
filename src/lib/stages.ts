import type { Stage, StageStatus } from './types'

const SEVERITY: StageStatus[] = ['on_time', 'at_risk', 'delayed']

/** A project is as healthy as its worst unfinished-or-late stage. Statuses are computed in the database. */
export function worstStatus(stages: Pick<Stage, 'status'>[]): StageStatus | null {
  if (stages.length === 0) return null
  return stages.reduce<StageStatus>((worst, s) => (SEVERITY.indexOf(s.status) > SEVERITY.indexOf(worst) ? s.status : worst), 'on_time')
}

export const STATUS_LABEL: Record<StageStatus, string> = {
  on_time: 'On time',
  at_risk: 'At risk',
  delayed: 'Delayed',
}

const dayFmt = new Intl.DateTimeFormat('en-AU', { day: 'numeric', month: 'short', year: 'numeric' })
/** Format a date-only string (YYYY-MM-DD) without any timezone shifting. */
export function formatDay(day: string): string {
  const [y, m, d] = day.split('-').map(Number)
  return dayFmt.format(new Date(y, m - 1, d))
}

export type StageState = 'done' | 'in_progress' | 'not_started'
export function stageState(s: Pick<Stage, 'actual_start' | 'actual_end'>): StageState {
  if (s.actual_end) return 'done'
  return s.actual_start ? 'in_progress' : 'not_started'
}
