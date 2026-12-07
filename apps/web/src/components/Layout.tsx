import { NavLink, Outlet, useNavigate, Link } from 'react-router-dom';
import { useState } from 'react';
import {
  LayoutDashboard, Wand2, PenTool, Network, GalleryHorizontal, FileCode2, MessageCircleQuestion, Lightbulb, LayoutTemplate,
  Layers, CalendarDays, Library, Captions, Megaphone, Link2, BarChart3, Palette, Bot, Settings, Search, Plus, LogOut, Moon, Sun,
  Users, CreditCard, ShieldCheck, ChevronsUpDown, Check,
} from 'lucide-react';
import * as DropdownMenu from '@radix-ui/react-dropdown-menu';
import { useQueryClient } from '@tanstack/react-query';
import { useMe, useLogout, useActiveBrand, useSession } from '@/lib/queries';
import { api } from '@/lib/api';
import { toast, errMsg } from '@/lib/toast';
import { useThemeMode } from '@/lib/theme';
import { Button, Badge, Tip } from './ui';
import { cn } from '@/lib/utils';

type Item = { to: string; label: string; icon: React.ComponentType<{ className?: string }>; phase?: number; adminOnly?: boolean };
const NAV: Array<{ section?: string; items: Item[] }> = [
  { items: [
    { to: '/', label: 'Dashboard', icon: LayoutDashboard },
    { to: '/create', label: 'Create Content', icon: Wand2 },
  ] },
  { section: 'Studios', items: [
    { to: '/studio', label: 'Infographic Studio', icon: PenTool },
    { to: '/planned/architecture', label: 'Architecture Studio', icon: Network, phase: 2 },
    { to: '/carousels', label: 'Carousel Studio', icon: GalleryHorizontal },
    { to: '/planned/cheatsheet', label: 'Cheat Sheet Studio', icon: FileCode2, phase: 2 },
    { to: '/planned/interview', label: 'Interview Question Studio', icon: MessageCircleQuestion, phase: 2 },
  ] },
  { section: 'Content', items: [
    { to: '/planned/ideas', label: 'Content Ideas', icon: Lightbulb, phase: 3 },
    { to: '/templates', label: 'Template Library', icon: LayoutTemplate },
    { to: '/planned/bulk', label: 'Bulk Generator', icon: Layers, phase: 3 },
    { to: '/calendar', label: 'Content Calendar', icon: CalendarDays },
    { to: '/library', label: 'Content Library', icon: Library },
    { to: '/planned/captions', label: 'Caption Generator', icon: Captions, phase: 3 },
  ] },
  { section: 'Marketing', items: [
    { to: '/planned/campaigns', label: 'Campaign Manager', icon: Megaphone, phase: 4 },
    { to: '/planned/utm', label: 'UTM Builder', icon: Link2, phase: 4 },
    { to: '/planned/analytics', label: 'Analytics', icon: BarChart3, phase: 4 },
  ] },
  { section: 'Settings', items: [
    { to: '/brand', label: 'Brand Kit', icon: Palette },
    { to: '/ai', label: 'AI Settings', icon: Bot },
    { to: '/team', label: 'Team & Workspace', icon: Users },
    { to: '/billing', label: 'Plan & Usage', icon: CreditCard },
    { to: '/settings', label: 'Account Settings', icon: Settings },
    { to: '/admin', label: 'Administration', icon: ShieldCheck, adminOnly: true },
  ] },
];

function WorkspaceSwitcher() {
  const s = useSession();
  const qc = useQueryClient();
  const ws = s.data?.workspace;
  async function switchTo(id: string) {
    try { await api.post('/api/workspaces/switch', { workspaceId: id }); qc.clear(); window.location.href = '/'; }
    catch (e) { toast.error('Could not switch', errMsg(e)); }
  }
  async function create() {
    const name = prompt('Name of the new workspace');
    if (!name?.trim()) return;
    try { const r = await api.post<{ workspace: { id: string } }>('/api/workspaces', { name: name.trim() }); await switchTo(r.workspace.id); }
    catch (e) { toast.error('Could not create workspace', errMsg(e)); }
  }
  if (!ws) return null;
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger className="mx-3 mb-2 flex items-center gap-2 rounded-lg border border-line px-2.5 py-2 text-left text-sm hover:bg-panel2" aria-label="Switch workspace">
        <div className="min-w-0 flex-1"><div className="truncate font-medium">{ws.name}</div><div className="text-[11px] text-muted">{ws.planName}{s.data?.saas && ws.limits.exportsPerMonth !== null && ws.usage ? ` · ${ws.usage.exports}/${ws.limits.exportsPerMonth} exports` : ''}</div></div>
        <ChevronsUpDown className="h-4 w-4 text-muted" />
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content align="start" sideOffset={4} className="z-50 w-56 rounded-xl border border-line bg-panel p-1 text-sm shadow-xl">
          <DropdownMenu.Label className="px-2 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted">Workspaces</DropdownMenu.Label>
          {s.data?.workspaces.map((w) => (
            <DropdownMenu.Item key={w.id} onSelect={() => w.id !== ws.id && switchTo(w.id)} className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 outline-none data-[highlighted]:bg-panel2">
              <span className="flex-1 truncate">{w.name}</span>{w.id === ws.id && <Check className="h-4 w-4 text-primary" />}
            </DropdownMenu.Item>
          ))}
          <DropdownMenu.Separator className="my-1 h-px bg-line" />
          <DropdownMenu.Item onSelect={create} className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 outline-none data-[highlighted]:bg-panel2"><Plus className="h-4 w-4" />New workspace</DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

export function Layout() {
  const me = useMe();
  const logout = useLogout();
  const { brand } = useActiveBrand();
  const nav = useNavigate();
  const [q, setQ] = useState('');
  const { resolved, toggle } = useThemeMode();
  return (
    <div className="flex h-full">
      <aside className="flex w-64 shrink-0 flex-col border-r border-line bg-panel">
        <Link to="/" className="flex items-center gap-2.5 px-5 py-4">
          <div className="grid h-8 w-8 place-items-center rounded-lg bg-gradient-to-br from-primary to-[#7C3AED] text-sm font-black text-white">CS</div>
          <div className="leading-tight">
            <div className="text-sm font-bold">Content Studio</div>
            <div className="max-w-[160px] truncate text-[11px] text-muted">{brand?.name ?? ''}</div>
          </div>
        </Link>
        <WorkspaceSwitcher />
        <nav className="flex-1 overflow-y-auto px-3 pb-4">
          {NAV.map((g, i) => (
            <div key={i} className="mb-3">
              {g.section && <div className="px-2 pb-1 pt-2 text-[10px] font-semibold uppercase tracking-wider text-muted/70">{g.section}</div>}
              {g.items.filter((it) => !it.adminOnly || me.data?.role === 'admin').map((it) => (
                <NavLink key={it.to} to={it.to} end={it.to === '/'} className={({ isActive }) => cn('group flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm transition', isActive ? 'bg-primary/12 bg-primary/10 font-medium text-fg' : 'text-muted hover:bg-panel2 hover:text-fg', it.phase && 'opacity-60')}>
                  <it.icon className="h-4 w-4 shrink-0" />
                  <span className="flex-1 truncate">{it.label}</span>
                  {it.phase && <Badge className="px-1.5 py-0 text-[9px]">P{it.phase}</Badge>}
                </NavLink>
              ))}
            </div>
          ))}
        </nav>
        <div className="border-t border-line p-3">
          <div className="flex items-center gap-2">
            <div className="grid h-8 w-8 place-items-center rounded-full bg-panel2 text-xs font-bold">{me.data?.name?.slice(0, 1).toUpperCase()}</div>
            <div className="min-w-0 flex-1 leading-tight">
              <div className="truncate text-sm font-medium">{me.data?.name}</div>
              <div className="truncate text-[11px] text-muted">{me.data?.email}</div>
            </div>
            <Tip label="Sign out"><Button variant="ghost" size="iconSm" onClick={() => logout.mutate()} aria-label="Sign out"><LogOut className="h-4 w-4" /></Button></Tip>
          </div>
        </div>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 shrink-0 items-center gap-3 border-b border-line bg-panel/60 px-6 backdrop-blur">
          <form className="relative w-full max-w-md" onSubmit={(e) => { e.preventDefault(); nav(`/library?q=${encodeURIComponent(q)}`); }}>
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search content, topics, tags…" aria-label="Search content" className="h-9 w-full rounded-lg border border-line bg-panel2/60 pl-9 pr-3 text-sm placeholder:text-muted/70 focus:border-primary/50 focus:outline-none" />
          </form>
          <div className="ml-auto flex items-center gap-2">
            <Tip label={resolved === 'dark' ? 'Light mode' : 'Dark mode'}><Button variant="ghost" size="icon" onClick={toggle} aria-label="Toggle theme">{resolved === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}</Button></Tip>
            <Button variant="accent" onClick={() => nav('/create')}><Plus className="h-4 w-4" />Create</Button>
          </div>
        </header>
        <main className="min-h-0 flex-1 overflow-y-auto"><Outlet /></main>
      </div>
    </div>
  );
}
