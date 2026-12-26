import { useState } from 'react'
import { deletePhoto, type Photo } from '../lib/photos'

export function PhotoGrid({ photos, urls, canDelete, onChanged }: {
  photos: Photo[]
  urls: Record<string, string>
  canDelete: (p: Photo) => boolean
  onChanged: () => void
}) {
  const [open, setOpen] = useState<Photo | null>(null)
  const [error, setError] = useState<string | null>(null)
  if (photos.length === 0) return null

  async function remove(p: Photo) {
    const ok = await deletePhoto(p)
    setError(ok ? null : 'Could not delete that photo.')
    if (ok) {
      setOpen(null)
      onChanged()
    }
  }

  return (
    <>
      <ul className="mt-2 flex flex-wrap gap-2" aria-label="Photos">
        {photos.map((p, i) => (
          <li key={p.id}>
            <button onClick={() => setOpen(p)} className="block h-20 w-20 overflow-hidden rounded bg-stone-200" aria-label={`Open photo ${i + 1} of ${photos.length}`}>
              {urls[p.storage_path] && <img src={urls[p.storage_path]} alt="" loading="lazy" className="h-full w-full object-cover" />}
            </button>
          </li>
        ))}
      </ul>
      {error && <p role="alert" className="mt-1 text-sm text-red-800">{error}</p>}
      {open && (
        <div role="dialog" aria-modal="true" aria-label="Photo" className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-3 bg-black/90 p-4">
          {urls[open.storage_path] && <img src={urls[open.storage_path]} alt="Site photo" className="max-h-[75dvh] max-w-full object-contain" />}
          <div className="flex gap-3">
            <button onClick={() => setOpen(null)} className="min-h-12 rounded bg-white px-6 font-semibold">Close</button>
            {canDelete(open) && <button onClick={() => void remove(open)} className="min-h-12 rounded bg-red-700 px-6 font-semibold text-white">Delete photo</button>}
          </div>
        </div>
      )}
    </>
  )
}
