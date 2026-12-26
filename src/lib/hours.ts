import type { Shift } from './types'

/** Hours between sign-on and sign-off, to 2 decimals. An open shift counts up to `now`. */
export function shiftHours(s: Pick<Shift, 'sign_on_at' | 'sign_off_at'>, now = Date.now()): number {
  const end = s.sign_off_at ? new Date(s.sign_off_at).getTime() : now
  return Math.max(0, Math.round(((end - new Date(s.sign_on_at).getTime()) / 3_600_000) * 100) / 100)
}

export const formatHours = (h: number) => `${h.toFixed(2)} h`
