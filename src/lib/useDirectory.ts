import { useEffect, useMemo, useState } from 'react'
import { supabase } from './supabase'
import type { DirectoryEntry } from './types'

/** Names of the people on the staff (no phone numbers). Staff only; clients get nothing. */
export function useDirectory() {
  const [people, setPeople] = useState<DirectoryEntry[]>([])
  useEffect(() => {
    supabase?.from('team_directory').select('user_id, full_name, role').order('full_name')
      .then(({ data }) => setPeople((data ?? []) as DirectoryEntry[]))
  }, [])
  const names = useMemo(() => Object.fromEntries(people.map((p) => [p.user_id, p.full_name || 'Unnamed'])), [people])
  return { people, names, nameOf: (id: string | null) => (id ? names[id] ?? 'Unknown' : 'Unassigned') }
}
