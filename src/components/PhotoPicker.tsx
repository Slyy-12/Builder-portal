import { useId, useState } from 'react'
import { ACCEPT, MAX_PHOTOS, validatePhoto } from '../lib/photos'

/** Choose up to `max` photos (camera or gallery). The parent decides when to upload them. */
export function PhotoPicker({ files, onChange, max = MAX_PHOTOS }: { files: File[]; onChange: (files: File[]) => void; max?: number }) {
  const id = useId()
  const [message, setMessage] = useState<string | null>(null)

  function add(list: FileList | null) {
    if (!list) return
    const next = [...files]
    let note: string | null = null
    for (const f of Array.from(list)) {
      const problem = validatePhoto(f)
      if (problem) note = problem
      else if (next.length >= max) note = `You can add up to ${max} photos.`
      else next.push(f)
    }
    setMessage(note)
    onChange(next)
  }

  return (
    <div>
      <label htmlFor={id} className="inline-flex min-h-12 cursor-pointer items-center rounded border border-stone-400 bg-white px-4 font-medium">
        Add photos
      </label>
      <input id={id} type="file" accept={ACCEPT} multiple className="sr-only" onChange={(e) => { add(e.target.files); e.target.value = '' }} />
      <span className="ml-3 text-sm text-stone-600">{files.length} of {max}</span>
      {files.length > 0 && (
        <ul className="mt-2 flex flex-col gap-1 text-sm">
          {files.map((f, i) => (
            <li key={`${f.name}-${i}`} className="flex items-center justify-between rounded bg-stone-100 px-2 py-1">
              <span className="truncate">{f.name}</span>
              <button type="button" onClick={() => onChange(files.filter((_, j) => j !== i))} className="min-h-11 px-3 underline" aria-label={`Remove ${f.name}`}>Remove</button>
            </li>
          ))}
        </ul>
      )}
      {message && <p role="alert" className="mt-2 text-sm text-red-800">{message}</p>}
      <p className="mt-2 text-xs text-stone-600">Photos are private to your team. Avoid people’s faces and number plates where you can.</p>
    </div>
  )
}
