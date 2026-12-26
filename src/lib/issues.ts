import type { IssueStatus, Severity } from './types'

export const SEVERITY_LABEL: Record<Severity, string> = { low: 'Low', medium: 'Medium', high: 'High', critical: 'Critical' }
export const SEVERITIES: Severity[] = ['low', 'medium', 'high', 'critical']
export const STATUS_LABEL: Record<IssueStatus, string> = { open: 'Open', in_progress: 'In progress', resolved: 'Resolved' }
export const STATUSES: IssueStatus[] = ['open', 'in_progress', 'resolved']
export const WEATHER = ['Fine', 'Cloudy', 'Rain', 'Wind', 'Storm', 'Hot', 'Other']

/** Most urgent first, then newest. */
export function byUrgency<T extends { severity: Severity; created_at: string }>(list: T[]): T[] {
  return [...list].sort((a, b) => SEVERITIES.indexOf(b.severity) - SEVERITIES.indexOf(a.severity) || b.created_at.localeCompare(a.created_at))
}
