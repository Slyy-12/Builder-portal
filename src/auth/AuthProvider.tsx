import type { Session } from '@supabase/supabase-js'
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { primaryMembership } from '../lib/roles'
import { supabase } from '../lib/supabase'
import type { Membership } from '../lib/types'
import { AuthContext, type AuthState } from './context'

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [sessionReady, setSessionReady] = useState(!supabase)
  // Memberships are tagged with the user they were loaded for, so a stale result is never used.
  const [loaded, setLoaded] = useState<{ userId: string; membership: Membership | null } | null>(null)

  useEffect(() => {
    if (!supabase) return
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session)
      setSessionReady(true)
    })
    // Keep this callback synchronous: calling Supabase from inside it can deadlock.
    const { data } = supabase.auth.onAuthStateChange((_event, next) => setSession(next))
    return () => data.subscription.unsubscribe()
  }, [])

  const userId = session?.user.id
  useEffect(() => {
    if (!supabase || !userId) return
    let cancelled = false
    supabase
      .from('memberships')
      .select('org_id, role, orgs(name)')
      .eq('user_id', userId)
      .then(({ data }) => {
        if (!cancelled) setLoaded({ userId, membership: primaryMembership((data ?? []) as unknown as Membership[]) })
      })
    return () => {
      cancelled = true
    }
  }, [userId])

  const membershipReady = !userId || loaded?.userId === userId
  const membership = userId && loaded?.userId === userId ? loaded.membership : null

  const value = useMemo<AuthState>(
    () => ({
      loading: !sessionReady || !membershipReady,
      session,
      user: session ? { id: session.user.id, email: session.user.email } : null,
      membership,
      signOut: async () => {
        await supabase?.auth.signOut()
      },
    }),
    [sessionReady, membershipReady, session, membership],
  )
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
