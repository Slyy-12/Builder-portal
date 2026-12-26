import { Route, Routes } from 'react-router-dom'
import { RequireRole } from './components/Guard'
import { Layout } from './components/Layout'
import { ClientHome } from './pages/ClientHome'
import { Forgot } from './pages/Forgot'
import { Leave } from './pages/Leave'
import { IssueDetail } from './pages/IssueDetail'
import { Issues } from './pages/Issues'
import { Landing } from './pages/Landing'
import { Login } from './pages/Login'
import { MyTimesheets } from './pages/MyTimesheets'
import { NoAccess } from './pages/NoAccess'
import { ProjectTimeline } from './pages/ProjectTimeline'
import { Projects } from './pages/Projects'
import { Reports } from './pages/Reports'
import { StaffToday } from './pages/StaffToday'
import { TeamTimesheets } from './pages/TeamTimesheets'
import { UpdatePassword } from './pages/UpdatePassword'
import { MANAGER_ROLES, STAFF_ROLES } from './lib/roles'
import { supabaseConfigured } from './lib/supabase'

export default function App() {
  if (!supabaseConfigured) {
    return (
      <div className="p-6">
        <h1 className="text-xl font-bold">Not configured</h1>
        <p>Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY (see .env.example).</p>
      </div>
    )
  }
  return (
    <Routes>
      <Route path="/" element={<Landing />} />
      <Route path="/login" element={<Login />} />
      <Route path="/forgot" element={<Forgot />} />
      <Route path="/update-password" element={<UpdatePassword />} />
      <Route path="/no-access" element={<NoAccess />} />
      <Route path="/staff" element={<RequireRole roles={STAFF_ROLES}><StaffToday /></RequireRole>} />
      <Route path="/staff/timesheets" element={<RequireRole roles={STAFF_ROLES}><MyTimesheets /></RequireRole>} />
      <Route path="/staff/team" element={<RequireRole roles={MANAGER_ROLES}><TeamTimesheets /></RequireRole>} />
      <Route path="/staff/leave" element={<RequireRole roles={STAFF_ROLES}><Leave /></RequireRole>} />
      <Route path="/staff/reports" element={<RequireRole roles={STAFF_ROLES}><Reports /></RequireRole>} />
      <Route path="/staff/issues" element={<RequireRole roles={STAFF_ROLES}><Issues /></RequireRole>} />
      <Route path="/staff/issues/:id" element={<RequireRole roles={STAFF_ROLES}><IssueDetail /></RequireRole>} />
      <Route path="/staff/projects" element={<RequireRole roles={STAFF_ROLES}><Projects /></RequireRole>} />
      <Route path="/staff/projects/:id" element={<RequireRole roles={STAFF_ROLES}><ProjectTimeline /></RequireRole>} />
      <Route path="/client/projects/:id" element={<RequireRole roles={['client']}><ProjectTimeline /></RequireRole>} />
      <Route path="/client" element={<RequireRole roles={['client']}><ClientHome /></RequireRole>} />
      <Route path="*" element={<Layout title="Page not found"><p>That page doesn’t exist.</p></Layout>} />
    </Routes>
  )
}
