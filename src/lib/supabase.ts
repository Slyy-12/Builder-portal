import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

/** Browser client. Uses the public anon key only; RLS decides what each user can see.
 *  The service-role key must never appear in this app. */
export const supabase = url && anonKey ? createClient(url, anonKey) : null
export const supabaseConfigured = supabase !== null
