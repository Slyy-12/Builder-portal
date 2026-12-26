import { useState, type FormEvent } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { useAuth } from '../auth/context'
import { Layout } from '../components/Layout'
import { homeFor } from '../lib/roles'
import { supabase } from '../lib/supabase'

export function Login() {
  const { loading, user, membership } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  if (!loading && user && membership) return <Navigate to={homeFor(membership.role)} replace />

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!supabase) return
    setBusy(true)
    setError(null)
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
    // One generic message: don't reveal whether the email exists.
    if (error) setError('Email or password is incorrect.')
    setBusy(false)
  }

  return (
    <Layout title="Log in">
      <form onSubmit={submit} className="flex flex-col gap-4">
        <label className="flex flex-col gap-1">
          <span className="font-medium">Email</span>
          <input type="email" required autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)}
            className="min-h-12 rounded border border-stone-400 px-3 text-lg" />
        </label>
        <label className="flex flex-col gap-1">
          <span className="font-medium">Password</span>
          <input type="password" required autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)}
            className="min-h-12 rounded border border-stone-400 px-3 text-lg" />
        </label>
        {error && <p role="alert" className="rounded bg-red-100 p-3 text-red-900">{error}</p>}
        <button type="submit" disabled={busy}
          className="min-h-14 rounded bg-stone-900 text-lg font-semibold text-stone-50 disabled:opacity-50">
          {busy ? 'Logging in…' : 'Log in'}
        </button>
        <Link to="/forgot" className="min-h-11 py-2 underline">Forgot your password?</Link>
        <p className="text-sm text-stone-600">Accounts are invite-only. Ask your administrator if you need one.</p>
      </form>
    </Layout>
  )
}
