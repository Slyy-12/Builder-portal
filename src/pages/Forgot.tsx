import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { Layout } from '../components/Layout'
import { supabase } from '../lib/supabase'

export function Forgot() {
  const [email, setEmail] = useState('')
  const [sent, setSent] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    await supabase?.auth.resetPasswordForEmail(email.trim(), { redirectTo: `${window.location.origin}/update-password` })
    // Same answer whether or not the email exists.
    setSent(true)
  }

  return (
    <Layout title="Reset your password">
      {sent ? (
        <p>If that email has an account, a reset link is on its way.</p>
      ) : (
        <form onSubmit={submit} className="flex flex-col gap-4">
          <label className="flex flex-col gap-1">
            <span className="font-medium">Email</span>
            <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)}
              className="min-h-12 rounded border border-stone-400 px-3 text-lg" />
          </label>
          <button type="submit" className="min-h-14 rounded bg-stone-900 text-lg font-semibold text-stone-50">Send reset link</button>
        </form>
      )}
      <Link to="/login" className="mt-4 inline-block min-h-11 py-2 underline">Back to login</Link>
    </Layout>
  )
}
