import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Bell, ChevronsLeft, ChevronsRight, LogOut, Menu, Printer, Search, KeyRound } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { NAV, type NavItem } from '@/routes/nav';
import { cn } from '@/lib/utils';
import { api } from '@/services/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Avatar, StageBadge, EnquiryBadge } from '@/components/common';
import { useDebounce, useSettings } from '@/hooks/useData';

function useVisibleNav() {
  const { canAny } = useAuth();
  return NAV.filter((n) => !n.any || canAny(...n.any));
}

function NavList({ items, collapsed, onNavigate }: { items: NavItem[]; collapsed?: boolean; onNavigate?: () => void }) {
  const { data: unread } = useQuery({ queryKey: ['unread'], queryFn: () => api.get<{ unread: number }>('/notifications/unread-count'), refetchInterval: 20_000 });
  let lastSection = '';
  return (
    <nav className="flex-1 space-y-0.5 overflow-y-auto px-2 py-3 no-scrollbar">
      {items.map((n) => {
        const header = !collapsed && n.section !== lastSection ? n.section : null;
        lastSection = n.section ?? '';
        return (
          <div key={n.to}>
            {header && <p className="px-3 pb-1 pt-4 text-[10px] font-semibold uppercase tracking-widest text-sidebar-foreground/50 first:pt-1">{header}</p>}
            <NavLink
              to={n.to}
              end={n.to === '/'}
              onClick={onNavigate}
              title={collapsed ? n.label : undefined}
              className={({ isActive }) =>
                cn('group flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium text-sidebar-foreground/75 transition-colors hover:bg-white/10 hover:text-white', isActive && 'bg-white/12 text-white', collapsed && 'justify-center px-2')
              }
            >
              <n.icon className="h-4 w-4 shrink-0" />
              {!collapsed && <span className="truncate">{n.label}</span>}
              {n.to === '/notifications' && !!unread?.unread && (
                <span className={cn('ml-auto rounded-full bg-red-500 px-1.5 text-[10px] font-semibold text-white', collapsed && 'absolute ml-5 -mt-4')}>{unread.unread}</span>
              )}
            </NavLink>
          </div>
        );
      })}
    </nav>
  );
}

function Brand({ collapsed }: { collapsed?: boolean }) {
  const { data } = useSettings();
  return (
    <Link to="/" className={cn('flex h-14 items-center gap-2.5 border-b border-white/10 px-4 text-white', collapsed && 'justify-center px-2')}>
      <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/15"><Printer className="h-4 w-4" /></span>
      {!collapsed && <span className="leading-tight"><span className="block text-sm font-semibold">{data?.businessName ?? 'The Print Shop'}</span><span className="block text-[11px] text-white/60">Workflow System</span></span>}
    </Link>
  );
}

function GlobalSearch() {
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const dq = useDebounce(q, 250);
  const nav = useNavigate();
  const ref = useRef<HTMLDivElement>(null);
  const { data } = useQuery({ queryKey: ['search', dq], queryFn: () => api.get('/search', { q: dq }), enabled: dq.length >= 2 });
  useEffect(() => {
    const h = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, []);
  const go = (to: string) => { setOpen(false); setQ(''); nav(to); };
  const empty = data && !data.jobs.length && !data.customers.length && !data.enquiries.length;
  return (
    <div ref={ref} className="relative w-full max-w-md">
      <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
      <Input value={q} onChange={(e) => { setQ(e.target.value); setOpen(true); }} onFocus={() => setOpen(true)} placeholder="Search job no., customer, phone, enquiry, quotation…" className="pl-8" aria-label="Global search" />
      {open && dq.length >= 2 && data && (
        <div className="absolute left-0 right-0 top-11 z-50 max-h-[70vh] overflow-y-auto rounded-lg border bg-popover p-1 shadow-lg">
          {empty && <p className="px-3 py-4 text-center text-sm text-muted-foreground">No matches</p>}
          {data.jobs.length > 0 && <p className="px-2 pt-2 text-[11px] font-semibold uppercase text-muted-foreground">Jobs</p>}
          {data.jobs.map((j: any) => (
            <button key={j._id} onClick={() => go(`/jobs/${j._id}`)} className="flex w-full items-center justify-between gap-2 rounded-md px-2 py-2 text-left text-sm hover:bg-accent">
              <span><span className="font-medium">{j.jobNumber}</span> <span className="text-muted-foreground">· {j.customer?.company || j.customer?.name} · {j.spec?.jobType}</span></span>
              <StageBadge stage={j.stage} />
            </button>
          ))}
          {data.enquiries.length > 0 && <p className="px-2 pt-2 text-[11px] font-semibold uppercase text-muted-foreground">Enquiries</p>}
          {data.enquiries.map((e: any) => (
            <button key={e._id} onClick={() => go(`/enquiries/${e._id}`)} className="flex w-full items-center justify-between gap-2 rounded-md px-2 py-2 text-left text-sm hover:bg-accent">
              <span><span className="font-medium">{e.reference}</span>{e.latestQuotation && <span className="text-muted-foreground"> / {e.latestQuotation.reference}</span>} <span className="text-muted-foreground">· {e.customer?.company || e.customer?.name}</span></span>
              <EnquiryBadge status={e.status} />
            </button>
          ))}
          {data.customers.length > 0 && <p className="px-2 pt-2 text-[11px] font-semibold uppercase text-muted-foreground">Customers</p>}
          {data.customers.map((c: any) => (
            <button key={c._id} onClick={() => go(`/customers/${c._id}`)} className="flex w-full items-center justify-between rounded-md px-2 py-2 text-left text-sm hover:bg-accent">
              <span><span className="font-medium">{c.name}</span>{c.company && <span className="text-muted-foreground"> · {c.company}</span>}</span>
              <span className="text-xs text-muted-foreground">{c.phone}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export default function AppLayout() {
  const { user, logout } = useAuth();
  const items = useVisibleNav();
  const [collapsed, setCollapsed] = useState(() => {
    try { return localStorage.getItem('ps.sidebar') === 'collapsed'; } catch { return false; }
  });
  const [mobileOpen, setMobileOpen] = useState(false);
  const loc = useLocation();
  const nav = useNavigate();
  const { data: unread } = useQuery({ queryKey: ['unread'], queryFn: () => api.get<{ unread: number }>('/notifications/unread-count'), refetchInterval: 20_000 });
  useEffect(() => setMobileOpen(false), [loc.pathname]);
  const toggle = () => {
    setCollapsed((c) => {
      try { localStorage.setItem('ps.sidebar', c ? 'open' : 'collapsed'); } catch { /* ignore */ }
      return !c;
    });
  };

  return (
    <div className="flex min-h-dvh">
      <aside className={cn('sticky top-0 hidden h-dvh flex-col bg-sidebar transition-[width] duration-200 lg:flex', collapsed ? 'w-16' : 'w-64')}>
        <Brand collapsed={collapsed} />
        <NavList items={items} collapsed={collapsed} />
        <button onClick={toggle} className="flex items-center justify-center gap-2 border-t border-white/10 py-3 text-xs text-sidebar-foreground/60 hover:text-white" aria-label="Collapse sidebar">
          {collapsed ? <ChevronsRight className="h-4 w-4" /> : <><ChevronsLeft className="h-4 w-4" /> Collapse</>}
        </button>
      </aside>

      <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
        <SheetContent side="left" className="bg-sidebar p-0 text-sidebar-foreground">
          <SheetTitle className="sr-only">Navigation</SheetTitle>
          <Brand />
          <NavList items={items} onNavigate={() => setMobileOpen(false)} />
        </SheetContent>
      </Sheet>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-40 flex h-14 items-center gap-2 border-b bg-background/95 px-3 backdrop-blur sm:px-5">
          <Button variant="ghost" size="icon" className="lg:hidden" onClick={() => setMobileOpen(true)} aria-label="Open menu"><Menu /></Button>
          <GlobalSearch />
          <div className="ml-auto flex items-center gap-1">
            <Button variant="ghost" size="icon" className="relative" onClick={() => nav('/notifications')} aria-label="Notifications">
              <Bell />
              {!!unread?.unread && <span className="absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-semibold text-white" data-testid="unread-count">{unread.unread}</span>}
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button className="flex items-center gap-2 rounded-md px-1.5 py-1 hover:bg-accent" aria-label="Account menu">
                  <Avatar name={user?.name} />
                  <span className="hidden text-left leading-tight md:block"><span className="block text-sm font-medium">{user?.name}</span><span className="block text-[11px] text-muted-foreground">{user?.roleName}</span></span>
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuLabel><span className="block">{user?.name}</span><span className="block text-xs font-normal text-muted-foreground">{user?.email}</span></DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={() => nav('/settings')}><KeyRound /> Change password</DropdownMenuItem>
                <DropdownMenuItem onSelect={() => logout()}><LogOut /> Sign out</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>
        <main className="mx-auto w-full max-w-[1400px] flex-1 px-3 py-4 sm:px-5 sm:py-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
