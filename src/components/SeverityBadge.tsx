import { SEVERITY_LABEL } from '../lib/issues'
import type { Severity } from '../lib/types'

const STYLE: Record<Severity, string> = {
  low: 'bg-stone-200 text-stone-900',
  medium: 'bg-sky-100 text-sky-900',
  high: 'bg-amber-100 text-amber-900',
  critical: 'bg-red-100 text-red-900',
}
export function SeverityBadge({ severity }: { severity: Severity }) {
  return <span className={`rounded-full px-2 py-1 text-sm font-semibold ${STYLE[severity]}`}>{SEVERITY_LABEL[severity]}</span>
}
