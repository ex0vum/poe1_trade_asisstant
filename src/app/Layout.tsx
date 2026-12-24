import { Link, Outlet } from 'react-router'

export function Layout() {
  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <header className="border-b border-slate-800">
        <div className="mx-auto flex max-w-5xl items-center gap-6 px-4 py-4">
          <Link to="/" className="text-lg font-semibold tracking-tight">
            makler
          </Link>
          <nav className="flex gap-4 text-sm text-slate-300">
            <Link to="/" className="hover:text-slate-100">
              Сессии
            </Link>
            <Link to="/currencies" className="hover:text-slate-100">
              Валюты
            </Link>
          </nav>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-4 py-6">
        <Outlet />
      </main>
    </div>
  )
}
