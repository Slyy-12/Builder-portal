import type { Session } from '@supabase/supabase-js'
import { createContext, useContext } from 'react'
import type { Membership } from '../lib/types'

export interface AuthState {
  loading: boolean
  session: Session | null
  user: { id: string; email?: string } | null
  membership: Membership | null
  signOut: () => Promise<void>
}

export const AuthContext = createContext<AuthState | null>(null)

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}
