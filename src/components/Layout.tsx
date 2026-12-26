import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../auth/context'

export function Layout({ title, children }: { title?: string; children: ReactNode }) {
  const { user, membership, signOut } = useAuth()
  return (
    <div className="flex min-h-dvh flex-col bg-stone-50 text-stone-900">
      <header className="flex items-center justify-between bg-stone-900 px-4 py-3 text-stone-50">
        <Link to="/" className="text-lg font-bold">Rock Salt</Link>
        {user && (
          <div className="flex items-center gap-3 text-sm">
            <span className="hidden sm:inline">{membership?.role}</span>
            <button onClick={() => void signOut()} className="min-h-11 rounded border border-stone-500 px-3">
              Sign out
            </button>
          </div>
        )}
      </header>
      <main className="mx-auto w-full max-w-xl flex-1 p-4">
        {title && <h1 className="mb-4 text-2xl font-bold">{title}</h1>}
        {children}
      </main>
      <footer className="p-4 text-center text-sm text-stone-600">Built by NxtGen Services</footer>
    </div>
  )
}
