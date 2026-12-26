import { useState } from 'react'
import { MAX_PHOTOS, uploadPhotos, type UploadTarget } from '../lib/photos'
import { PhotoPicker } from './PhotoPicker'

/** "Add photos" for an item that already exists (a report or issue). */
export function AddPhotos({ target, existing, onDone }: { target: UploadTarget; existing: number; onDone: () => void }) {
  const [open, setOpen] = useState(false)
  const [files, setFiles] = useState<File[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const room = MAX_PHOTOS - existing
  if (room <= 0) return <p className="mt-2 text-sm text-stone-600">Photo limit reached ({MAX_PHOTOS}).</p>
  if (!open) return <button onClick={() => setOpen(true)} className="mt-2 min-h-11 rounded border border-stone-400 px-4">Add photos</button>

  async function upload() {
    setBusy(true)
    const { failed } = await uploadPhotos(target, files, existing)
    setBusy(false)
    setError(failed ? `${failed} photo(s) could not be uploaded.` : null)
    setFiles([])
    if (!failed) setOpen(false)
    onDone()
  }

  return (
    <div className="mt-2 rounded border border-stone-300 p-3">
      <PhotoPicker files={files} onChange={setFiles} max={room} />
      {error && <p role="alert" className="mt-2 text-sm text-red-800">{error}</p>}
      <div className="mt-3 flex gap-2">
        <button onClick={() => void upload()} disabled={busy || files.length === 0} className="min-h-12 flex-1 rounded bg-stone-900 font-semibold text-white disabled:opacity-40">
          {busy ? 'Uploading…' : 'Upload'}
        </button>
        <button onClick={() => { setOpen(false); setFiles([]) }} className="min-h-12 rounded border border-stone-400 px-4">Cancel</button>
      </div>
    </div>
  )
}
