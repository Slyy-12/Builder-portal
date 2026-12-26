import { useCallback, useEffect, useState } from 'react'
import { BUCKET, type Photo } from './photos'
import { supabase } from './supabase'

/** Photos for a set of reports or issues, with short-lived signed URLs (never public links). */
export function usePhotos(column: 'report_id' | 'issue_id', parentIds: string[]) {
  const [photos, setPhotos] = useState<Photo[]>([])
  const [urls, setUrls] = useState<Record<string, string>>({})
  const key = parentIds.join(',')

  const reload = useCallback(async () => {
    if (!supabase || key === '') {
      setPhotos([])
      return
    }
    const { data } = await supabase.from('photos').select('*').in(column, key.split(',')).order('created_at')
    const rows = (data ?? []) as Photo[]
    setPhotos(rows)
    if (rows.length === 0) return
    const signed = await supabase.storage.from(BUCKET).createSignedUrls(rows.map((p) => p.storage_path), 3600)
    const map: Record<string, string> = {}
    for (const s of signed.data ?? []) if (s.path && s.signedUrl) map[s.path] = s.signedUrl
    setUrls(map)
  }, [column, key])

  useEffect(() => {
    // oxlint-disable-next-line react/set-state-in-effect
    void reload()
  }, [reload])

  const byParent = (id: string) => photos.filter((p) => p[column] === id)
  return { byParent, urls, reload }
}
