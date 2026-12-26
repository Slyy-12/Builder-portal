export type Role = 'owner' | 'supervisor' | 'staff' | 'client' | 'trade'

export interface Membership {
  org_id: string
  role: Role
  orgs: { name: string } | null
}

export interface Project {
  id: string
  name: string
  site_address: string | null
}

export interface Shift {
  id: string
  org_id: string
  user_id: string
  project_id: string | null
  location_kind: 'project' | 'office_other'
  sign_on_at: string
  sign_off_at: string | null
  notes: string | null
  projects: { name: string } | null
}

export type StageStatus = 'on_time' | 'at_risk' | 'delayed'

export interface Stage {
  id: string
  org_id: string
  project_id: string
  name: string
  position: number
  planned_start: string // YYYY-MM-DD
  planned_end: string
  actual_start: string | null
  actual_end: string | null
  status: StageStatus
}

export interface ProjectDetail extends Project {
  start_date: string | null
  target_end: string | null
  status: 'planning' | 'active' | 'on_hold' | 'complete'
}

export interface LeaveRequest {
  id: string
  org_id: string
  user_id: string
  type: 'annual' | 'sick' | 'personal' | 'unpaid' | 'time_off'
  start_date: string
  end_date: string
  reason: string | null
  status: 'pending' | 'approved' | 'declined'
  decided_by: string | null
  decided_at: string | null
}
