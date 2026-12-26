import { Layout } from '../components/Layout'

export function NoAccess() {
  return (
    <Layout title="No access yet">
      <p>Your account isn’t linked to a team or project yet. Ask your administrator to finish setting it up.</p>
    </Layout>
  )
}
