import { prepareImage } from './image'
import { supabase } from './supabase'

export const BUCKET = 'site-photos'
export const MAX_PHOTOS = 5
export const MAX_BYTES = 5 * 1024 * 1024
export const MAX_INPUT_BYTES = 25 * 1024 * 1024
export const ACCEPT = 'image/jpeg,image/png,image/webp'

export interface Photo {
  id: string
  org_id: string
  project_id: string
  report_id: string | null
  issue_id: string | null
  storage_path: string
  uploaded_by: string | null
}

/** Null if the file is acceptable, otherwise a message to show. */
export function validatePhoto(file: { type: string; size: number; name?: string }): string | null {
  if (!ACCEPT.split(',').includes(file.type)) return `${file.name ?? 'That file'} isn’t a JPEG, PNG or WebP photo.`
  if (file.size > MAX_INPUT_BYTES) return `${file.name ?? 'That photo'} is too large.`
  return null
}

export const photoPath = (orgId: string, projectId: string) => `${orgId}/${projectId}/${crypto.randomUUID()}.jpg`

export interface UploadTarget {
  orgId: string
  projectId: string
  userId: string
  parent: { report_id: string } | { issue_id: string }
}

/** Resize, upload and record each photo. Returns how many failed. Stops at the per-item limit. */
export async function uploadPhotos(target: UploadTarget, files: File[], existing = 0): Promise<{ saved: number; failed: number }> {
  if (!supabase) return { saved: 0, failed: files.length }
  let saved = 0
  let failed = 0
  for (const file of files.slice(0, Math.max(0, MAX_PHOTOS - existing))) {
    const path = photoPath(target.orgId, target.projectId)
    try {
      const blob = await prepareImage(file)
      if (blob.size > MAX_BYTES) throw new Error('too large')
      const up = await supabase.storage.from(BUCKET).upload(path, blob, { contentType: 'image/jpeg', upsert: false })
      if (up.error) throw up.error
      const row = await supabase.from('photos').insert({
        org_id: target.orgId, project_id: target.projectId, ...target.parent,
        storage_path: path, content_type: 'image/jpeg', size_bytes: blob.size, uploaded_by: target.userId,
      })
      if (row.error) {
        await supabase.storage.from(BUCKET).remove([path]) // don't leave an orphan file behind
        throw row.error
      }
      saved++
    } catch {
      failed++
    }
  }
  failed += Math.max(0, files.length - Math.max(0, MAX_PHOTOS - existing))
  return { saved, failed }
}

/** Delete the file first (its policy checks the photo record), then the record. */
export async function deletePhoto(photo: Photo): Promise<boolean> {
  if (!supabase) return false
  const file = await supabase.storage.from(BUCKET).remove([photo.storage_path])
  if (file.error) return false
  const row = await supabase.from('photos').delete().eq('id', photo.id)
  return !row.error
}
