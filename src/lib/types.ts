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
