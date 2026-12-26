import { Link, Navigate } from 'react-router-dom'
import { useAuth } from '../auth/context'
import { Layout } from '../components/Layout'
import { homeFor } from '../lib/roles'

// Visitor placeholder. The real public site comes in Phase 4.
export function Landing() {
  const { loading, user, membership } = useAuth()
  if (!loading && user && membership) return <Navigate to={homeFor(membership.role)} replace />
  return (
    <Layout>
      <h1 className="mb-2 text-3xl font-bold">Rock Salt Constructions</h1>
      <p className="mb-6 text-stone-700">Residential builder, West Sydney. Our public website is coming soon.</p>
      <Link to="/login" className="inline-flex min-h-14 items-center rounded bg-amber-500 px-6 text-lg font-semibold text-stone-900">
        Staff and client login
      </Link>
    </Layout>
  )
}
