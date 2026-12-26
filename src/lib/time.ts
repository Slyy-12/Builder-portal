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

// --- Sydney wall-clock <-> UTC, for the datetime-local inputs used when correcting a shift ---
const partsFmt = new Intl.DateTimeFormat('en-CA', {
  timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
})

function sydneyParts(d: Date) {
  const p = Object.fromEntries(partsFmt.formatToParts(d).map((x) => [x.type, x.value]))
  return { y: +p.year, m: +p.month, d: +p.day, h: +p.hour, min: +p.minute }
}

/** UTC instant -> 'YYYY-MM-DDTHH:mm' as shown on a Sydney clock. */
export function toSydneyInput(iso: string): string {
  const p = sydneyParts(new Date(iso))
  const z = (n: number) => String(n).padStart(2, '0')
  return `${p.y}-${z(p.m)}-${z(p.d)}T${z(p.h)}:${z(p.min)}`
}

/** 'YYYY-MM-DDTHH:mm' on a Sydney clock -> UTC ISO string. (The hour that repeats when daylight saving ends is ambiguous; the later one is used.) */
export function fromSydneyInput(local: string): string {
  const [date, time] = local.split('T')
  const [y, m, d] = date.split('-').map(Number)
  const [h, min] = time.split(':').map(Number)
  const wall = Date.UTC(y, m - 1, d, h, min)
  let utc = wall
  for (let i = 0; i < 3; i++) {
    const p = sydneyParts(new Date(utc))
    utc += wall - Date.UTC(p.y, p.m - 1, p.d, p.h, p.min)
  }
  return new Date(utc).toISOString()
}

/** Start of a Sydney calendar day (YYYY-MM-DD) as a UTC ISO string. */
export const sydneyDayStart = (day: string) => fromSydneyInput(`${day}T00:00`)

/** Add days to a YYYY-MM-DD calendar day. */
export function addDays(day: string, n: number): string {
  const [y, m, d] = day.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10)
}
