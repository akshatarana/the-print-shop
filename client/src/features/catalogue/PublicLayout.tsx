import { Link, NavLink, Outlet } from 'react-router-dom';
import { Printer } from 'lucide-react';
import { cn } from '@/lib/utils';

/** Customer-facing shell for the public catalogue (no sign-in). */
export default function PublicLayout() {
  return (
    <div className="flex min-h-dvh flex-col bg-white text-slate-900">
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4">
          <Link to="/products" className="flex items-center gap-2.5 font-semibold">
            <span className="grid h-9 w-9 place-items-center rounded-lg bg-slate-900 text-white"><Printer className="h-5 w-5" /></span>
            <span className="whitespace-nowrap text-base tracking-tight sm:text-lg">The Print Shop</span>
          </Link>
          <nav className="flex items-center gap-1 text-sm">
            <NavLink to="/products" end className={({ isActive }) => cn('hidden rounded-md px-3 py-2 font-medium sm:inline-block hover:bg-slate-100', isActive && 'text-slate-900', !isActive && 'text-slate-600')}>Products</NavLink>
            <a href="/products#quote" className="whitespace-nowrap rounded-md bg-amber-400 px-3 py-2 font-semibold text-slate-900 hover:bg-amber-300">Get a quote</a>
          </nav>
        </div>
      </header>
      <main className="flex-1"><Outlet /></main>
      <footer className="border-t border-slate-200 bg-slate-50">
        <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 py-8 text-sm text-slate-500 sm:flex-row sm:items-center sm:justify-between">
          <p>© {new Date().getFullYear()} The Print Shop · Printing, signage & branding</p>
          <Link to="/login" className="hover:text-slate-900">Staff sign in</Link>
        </div>
      </footer>
    </div>
  );
}
