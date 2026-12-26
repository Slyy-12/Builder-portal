import { STATUS_LABEL } from '../lib/stages'
import type { StageStatus } from '../lib/types'

const STYLE: Record<StageStatus, string> = {
  on_time: 'bg-emerald-100 text-emerald-900',
  at_risk: 'bg-amber-100 text-amber-900',
  delayed: 'bg-red-100 text-red-900',
}
const ICON: Record<StageStatus, string> = { on_time: '✓', at_risk: '!', delayed: '✕' }

// Text and icon as well as colour, so it reads in sunlight and for colour-blind users.
export function StatusBadge({ status }: { status: StageStatus }) {
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-1 text-sm font-semibold ${STYLE[status]}`}>
      <span aria-hidden="true">{ICON[status]}</span>
      {STATUS_LABEL[status]}
    </span>
  )
}
