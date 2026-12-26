import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/context'
import { Layout } from '../components/Layout'
import { supabase } from '../lib/supabase'

export function UpdatePassword() {
  const { loading, user } = useAuth()
  const navigate = useNavigate()
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!supabase) return
    const { error } = await supabase.auth.updateUser({ password })
    if (error) setError(error.message)
    else navigate('/', { replace: true })
  }

  if (!loading && !user) {
    return (
      <Layout title="Set a new password">
        <p>This link has expired. <Link to="/forgot" className="underline">Request a new one</Link>.</p>
      </Layout>
    )
  }
  return (
    <Layout title="Set a new password">
      <form onSubmit={submit} className="flex flex-col gap-4">
        <label className="flex flex-col gap-1">
          <span className="font-medium">New password (10+ characters)</span>
          <input type="password" required minLength={10} autoComplete="new-password" value={password}
            onChange={(e) => setPassword(e.target.value)} className="min-h-12 rounded border border-stone-400 px-3 text-lg" />
        </label>
        {error && <p role="alert" className="rounded bg-red-100 p-3 text-red-900">{error}</p>}
        <button type="submit" className="min-h-14 rounded bg-stone-900 text-lg font-semibold text-stone-50">Save password</button>
      </form>
    </Layout>
  )
}
