import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  AlertTriangle, Bell, CalendarCheck, CalendarDays, Bug, BarChart3, ChevronDown, ChevronRight, ClipboardList, FlaskConical,
  CalendarClock, Home, LayoutDashboard, LogOut, Menu, Search, Settings, ShieldAlert, User, Users, Wrench, X, FilePlus2, Building2,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { api } from '../api/client';
import { ROLE_LABEL, timeAgo } from '../lib';
import { Avatar } from './ui';
import { Brand } from './Logo';
import { notificationMeta } from './notificationMeta';

/* what each role sees in the sidebar */
const item = (to, label, icon) => ({ to, label, icon });
const DASH = item('/dashboard', 'Dashboard', LayoutDashboard);
const LABS = item('/labs', 'Laboratories', FlaskConical);
const AVAIL = item('/availability', 'Lab Availability', CalendarCheck);
const CAL = item('/calendar', 'Availability Calendar', CalendarDays);
const WARN = item('/warnings', 'Warnings & Alerts', ShieldAlert);

export const NAV = {
  student: [DASH, LABS, AVAIL, CAL, WARN],
  faculty: [DASH, LABS, AVAIL, CAL, item('/book', 'Book a Lab', FilePlus2), item('/bookings', 'My Bookings', ClipboardList), WARN],
  lab_staff: [DASH, LABS, AVAIL, CAL, item('/defects/report', 'Report Defect', Bug), item('/defects', 'Defect Management', Wrench), item('/timetable', 'Lab Timetable', CalendarClock), WARN],
  admin: [
    DASH, item('/bookings', 'Bookings', ClipboardList), item('/defects', 'Defect Management', Wrench),
    item('/users', 'User Management', Users), item('/manage/labs', 'Laboratory Management', Building2),
    AVAIL, CAL, item('/reports', 'Reports & Analytics', BarChart3), WARN,
  ],
};

const CRUMBS = {
  '/dashboard': ['Dashboard'],
  '/labs': ['Laboratories'],
  '/availability': ['Lab Availability'],
  '/calendar': ['Availability Calendar'],
  '/book': ['Bookings', 'Book a Lab'],
  '/bookings': ['Bookings'],
  '/defects/report': ['Defects', 'Report a Defect'],
  '/defects': ['Defects', 'Defect Management'],
  '/timetable': ['Laboratories', 'Lab Timetable'],
  '/warnings': ['Warnings & Alerts'],
  '/users': ['Administration', 'User Management'],
  '/manage/labs': ['Administration', 'Laboratory Management'],
  '/reports': ['Administration', 'Reports & Analytics'],
  '/profile': ['Account', 'My Profile'],
  '/settings': ['Account', 'Settings'],
};

function Breadcrumbs() {
  const { pathname } = useLocation();
  const { user } = useAuth();
  let trail = CRUMBS[pathname];
  if (/^\/labs\/\d+/.test(pathname)) trail = ['Laboratories', 'Lab Details'];
  if (pathname === '/bookings' && user.role === 'faculty') trail = ['Bookings', 'My Bookings'];
  if (pathname === '/bookings' && user.role === 'admin') trail = ['Administration', 'Booking Management'];
  if (!trail || pathname === '/dashboard') return null;
  return (
    <nav aria-label="Breadcrumb" className="mb-4 flex flex-wrap items-center gap-1.5 text-xs font-medium text-slate-500">
      <Link to="/dashboard" className="flex items-center gap-1 hover:text-navy-800"><Home className="h-3.5 w-3.5" />Home</Link>
      {trail.map((t, i) => (
        <span key={t} className="flex items-center gap-1.5">
          <ChevronRight className="h-3.5 w-3.5 text-slate-300" />
          <span className={i === trail.length - 1 ? 'text-navy-800' : ''}>{t}</span>
        </span>
      ))}
    </nav>
  );
}

function Sidebar({ open, onClose }) {
  const { user, logout } = useAuth();
  const items = NAV[user.role];
  return (
    <>
      {open && <div className="fixed inset-0 z-30 bg-navy-950/50 backdrop-blur-[2px] lg:hidden" onClick={onClose} />}
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-72 flex-col bg-gradient-to-b from-navy-900 to-navy-950 text-slate-300 transition-transform duration-200 lg:translate-x-0 ${
          open ? 'translate-x-0' : '-translate-x-full'
        }`}
        aria-label="Main navigation"
      >
        <div className="flex h-16 shrink-0 items-center justify-between px-5">
          <Brand light />
          <button className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 lg:hidden" onClick={onClose} aria-label="Close menu"><X className="h-5 w-5" /></button>
        </div>
        <p className="px-6 pb-2 pt-4 text-[11px] font-semibold uppercase tracking-widest text-slate-500">{ROLE_LABEL[user.role]} menu</p>
        <nav className="flex-1 space-y-1 overflow-y-auto px-3 pb-4 scroll-thin">
          {items.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to + label} to={to} end={to === '/dashboard' || to === '/defects' || to === '/labs'} onClick={onClose}
              className={({ isActive }) =>
                `group relative flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition ${
                  isActive ? 'bg-white/10 text-white' : 'text-slate-400 hover:bg-white/5 hover:text-white'
                }`}
            >
              {({ isActive }) => (
                <>
                  {isActive && <span className="absolute -left-3 top-1/2 h-6 w-1 -translate-y-1/2 rounded-r-full bg-teal-400" />}
                  <Icon className={`h-[18px] w-[18px] ${isActive ? 'text-teal-300' : 'text-slate-500 group-hover:text-teal-300'}`} />
                  {label}
                </>
              )}
            </NavLink>
          ))}
        </nav>
        <div className="space-y-1 border-t border-white/10 p-3">
          {[['/profile', 'My Profile', User], ['/settings', 'Settings', Settings]].map(([to, label, Icon]) => (
            <NavLink key={to} to={to} onClick={onClose}
              className={({ isActive }) => `flex items-center gap-3 rounded-xl px-3.5 py-2 text-sm font-medium transition ${isActive ? 'bg-white/10 text-white' : 'text-slate-400 hover:bg-white/5 hover:text-white'}`}>
              <Icon className="h-[18px] w-[18px]" />{label}
            </NavLink>
          ))}
          <button onClick={logout} className="flex w-full items-center gap-3 rounded-xl px-3.5 py-2 text-sm font-medium text-slate-400 transition hover:bg-rose-500/15 hover:text-rose-300">
            <LogOut className="h-[18px] w-[18px]" />Sign out
          </button>
        </div>
      </aside>
    </>
  );
}

function useOutside(ref, onOutside, active) {
  useEffect(() => {
    if (!active) return undefined;
    const h = (e) => ref.current && !ref.current.contains(e.target) && onOutside();
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, [ref, onOutside, active]);
}

function NotificationBell() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const isStudent = user.role === 'student';
  const [count, setCount] = useState(0);
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState(null);
  const ref = useRef(null);
  useOutside(ref, () => setOpen(false), open);

  const refresh = useCallback(async () => {
    try {
      if (isStudent) {
        const w = await api('/defects/warnings');
        setCount(w.defects.length + w.labs_under_maintenance.length);
      } else {
        setCount((await api('/notifications/unread-count')).unread);
      }
    } catch { /* ignore polling errors */ }
  }, [isStudent]);

  useEffect(() => { refresh(); }, [refresh, pathname]);
  useEffect(() => {
    const t = setInterval(refresh, 30000);
    return () => clearInterval(t);
  }, [refresh]);
  useEffect(() => { setOpen(false); }, [pathname]);

  const toggle = async () => {
    if (isStudent) { navigate('/warnings'); return; }
    const next = !open;
    setOpen(next);
    if (next) {
      try { setItems((await api('/notifications', { params: { limit: 6 } })).notifications); } catch { setItems([]); }
    }
  };

  const markAll = async () => {
    await api('/notifications/read-all', { method: 'PATCH' });
    setCount(0);
    setItems((l) => l && l.map((n) => ({ ...n, is_read: 1 })));
  };

  return (
    <div className="relative" ref={ref}>
      <button onClick={toggle} className="relative rounded-xl border border-slate-200 bg-white p-2.5 text-slate-600 transition hover:bg-slate-50 hover:text-navy-800"
        aria-label={isStudent ? `${count} active warnings` : `${count} unread notifications`}>
        {isStudent ? <AlertTriangle className="h-[18px] w-[18px]" /> : <Bell className="h-[18px] w-[18px]" />}
        {count > 0 && (
          <span className={`absolute -right-1 -top-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full px-1 text-[10px] font-bold text-white ${isStudent ? 'bg-orange-500' : 'bg-rose-500'}`}>
            {count > 99 ? '99+' : count}
          </span>
        )}
      </button>
      {open && (
        <div className="absolute right-0 top-full z-50 mt-2 w-[min(22rem,calc(100vw-2rem))] animate-fade-up overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-lift">
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
            <p className="font-display text-sm font-semibold text-navy-900">Notifications</p>
            {count > 0 && <button onClick={markAll} className="text-xs font-semibold text-teal-700 hover:underline">Mark all read</button>}
          </div>
          <div className="max-h-96 divide-y divide-slate-100 overflow-y-auto">
            {items === null && <p className="px-4 py-8 text-center text-sm text-slate-400">Loading...</p>}
            {items && items.length === 0 && <p className="px-4 py-8 text-center text-sm text-slate-400">You're all caught up.</p>}
            {items && items.map((n) => {
              const m = notificationMeta(n.type);
              return (
                <Link key={n.id} to="/warnings?tab=notifications" className={`flex gap-3 px-4 py-3 transition hover:bg-slate-50 ${n.is_read ? '' : 'bg-teal-50/40'}`}>
                  <span className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${m.cls}`}><m.icon className="h-4 w-4" /></span>
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-semibold text-navy-900">{n.title}</span>
                    <span className="line-clamp-2 text-xs text-slate-500">{n.message}</span>
                    <span className="mt-0.5 block text-[11px] text-slate-400">{timeAgo(n.created_at)}</span>
                  </span>
                </Link>
              );
            })}
          </div>
          <Link to="/warnings?tab=notifications" className="block border-t border-slate-100 bg-slate-50 px-4 py-2.5 text-center text-xs font-semibold text-navy-700 hover:bg-slate-100">
            View all notifications
          </Link>
        </div>
      )}
    </div>
  );
}

function ProfileMenu() {
  const { user, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const { pathname } = useLocation();
  useOutside(ref, () => setOpen(false), open);
  useEffect(() => setOpen(false), [pathname]);
  return (
    <div className="relative" ref={ref}>
      <button onClick={() => setOpen(!open)} className="flex items-center gap-2.5 rounded-xl border border-transparent p-1 pr-2 transition hover:border-slate-200 hover:bg-white" aria-haspopup="menu" aria-expanded={open}>
        <Avatar name={user.name} size="sm" />
        <span className="hidden text-left leading-tight md:block">
          <span className="block max-w-[10rem] truncate text-sm font-semibold text-navy-900">{user.name}</span>
          <span className="block text-[11px] font-medium text-slate-500">{ROLE_LABEL[user.role]}</span>
        </span>
        <ChevronDown className="hidden h-4 w-4 text-slate-400 md:block" />
      </button>
      {open && (
        <div className="absolute right-0 top-full z-50 mt-2 w-60 animate-fade-up overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-lift" role="menu">
          <div className="border-b border-slate-100 px-4 py-3">
            <p className="truncate text-sm font-semibold text-navy-900">{user.name}</p>
            <p className="truncate text-xs text-slate-500">{user.email}</p>
          </div>
          <div className="p-1.5">
            <Link to="/profile" className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm hover:bg-slate-50"><User className="h-4 w-4 text-slate-400" />My profile</Link>
            <Link to="/settings" className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm hover:bg-slate-50"><Settings className="h-4 w-4 text-slate-400" />Settings</Link>
            <button onClick={logout} className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-rose-600 hover:bg-rose-50"><LogOut className="h-4 w-4" />Sign out</button>
          </div>
        </div>
      )}
    </div>
  );
}

export default function Layout() {
  const [menu, setMenu] = useState(false);
  const [q, setQ] = useState('');
  const navigate = useNavigate();
  const { pathname } = useLocation();

  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);

  const search = (e) => {
    e.preventDefault();
    navigate(`/labs${q.trim() ? `?q=${encodeURIComponent(q.trim())}` : ''}`);
    setMenu(false);
  };

  return (
    <div className="min-h-screen lg:pl-72">
      <Sidebar open={menu} onClose={() => setMenu(false)} />
      <header className="sticky top-0 z-20 border-b border-slate-200/70 bg-slate-50/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-[1400px] items-center gap-3 px-4 sm:px-6 lg:px-8">
          <button className="rounded-xl border border-slate-200 bg-white p-2.5 text-slate-600 lg:hidden" onClick={() => setMenu(true)} aria-label="Open menu"><Menu className="h-[18px] w-[18px]" /></button>
          <form onSubmit={search} className="relative max-w-md flex-1" role="search">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input value={q} onChange={(e) => setQ(e.target.value)} className="input !rounded-full !bg-white !py-2 pl-10" placeholder="Search labs by name or block..." aria-label="Search laboratories" />
          </form>
          <div className="ml-auto flex items-center gap-2">
            <NotificationBell />
            <ProfileMenu />
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-[1400px] px-4 py-6 sm:px-6 lg:px-8">
        <Breadcrumbs />
        <div className="animate-fade-up"><Outlet /></div>
      </main>
    </div>
  );
}
