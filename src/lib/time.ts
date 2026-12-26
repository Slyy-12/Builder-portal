// Times are stored in UTC and always displayed in Australia/Sydney.
export const TZ = 'Australia/Sydney'

const timeFmt = new Intl.DateTimeFormat('en-AU', { timeZone: TZ, hour: 'numeric', minute: '2-digit', hour12: true })
const dateFmt = new Intl.DateTimeFormat('en-AU', { timeZone: TZ, weekday: 'short', day: 'numeric', month: 'short' })
const keyFmt = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' })

export const formatTime = (iso: string) => timeFmt.format(new Date(iso))
export const formatDate = (iso: string) => dateFmt.format(new Date(iso))
/** YYYY-MM-DD of the Sydney calendar day containing this instant. */
export const sydneyDay = (iso: string | Date) => keyFmt.format(typeof iso === 'string' ? new Date(iso) : iso)

export function formatDuration(ms: number): string {
  const mins = Math.max(0, Math.floor(ms / 60000))
  const h = Math.floor(mins / 60)
  const m = mins % 60
  return h > 0 ? `${h} h ${m} m` : `${m} m`
}
