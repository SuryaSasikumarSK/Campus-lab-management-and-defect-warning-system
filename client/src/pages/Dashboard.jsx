import { Link } from 'react-router-dom';
import {
  Area, AreaChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';
import {
  AlertTriangle, ArrowRight, Bell, Building2, CalendarCheck, CalendarClock, CheckCircle2, ClipboardList, DoorClosed, DoorOpen, FlaskConical,
  Hammer, Users, Wrench, ClipboardCheck, ShieldAlert, FilePlus2, Bug,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { api } from '../api/client';
import { useAsync } from '../hooks';
import { Async, Card, EmptyState, PageHeader, PriorityBadge, Skeleton, StatCard, BookingBadge, DefectBadge, Alert } from '../components/ui';
import { LabCard, WarningRow } from '../components/labParts';
import { notificationMeta } from '../components/notificationMeta';
import { fmtDate, fmtRange, fmtDateShort, timeAgo } from '../lib';

const greeting = () => {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
};

function DashSkeleton() {
  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-24" />)}</div>
      <div className="grid gap-6 lg:grid-cols-3"><Skeleton className="h-72 lg:col-span-2" /><Skeleton className="h-72" /></div>
    </div>
  );
}

function WarningsCard({ warnings }) {
  return (
    <Card title="Defect warnings" subtitle="Active equipment issues" action={<Link to="/warnings" className="text-xs font-semibold text-teal-700 hover:underline">View all</Link>}>
      {warnings.length === 0
        ? <EmptyState icon={CheckCircle2} title="No active defects" hint="All equipment is reported as working." />
        : <ul className="-my-3 divide-y divide-slate-100">{warnings.map((w) => <WarningRow key={w.id} w={w} />)}</ul>}
    </Card>
  );
}

/* ------------------------------ student ------------------------------ */
function StudentDash({ d }) {
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard icon={FlaskConical} label="Total laboratories" value={d.stats.total_labs} to="/labs" />
        <StatCard icon={DoorOpen} label="Available now" value={d.stats.available_labs} tone="green" to="/labs" />
        <StatCard icon={DoorClosed} label="In use now" value={d.stats.occupied_labs} tone="blue" to="/availability" />
        <StatCard icon={ShieldAlert} label="Active warnings" value={d.stats.active_warnings} tone="orange" to="/warnings" />
      </div>
      <Alert tone="info" className="mt-6">You have view-only access. Browse laboratory availability, schedules, equipment and warnings. Bookings are made by faculty.</Alert>
      <div className="mt-6 grid gap-6 xl:grid-cols-3">
        <div className="xl:col-span-2">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-lg font-semibold">Laboratories</h2>
            <Link to="/labs" className="flex items-center gap-1 text-sm font-semibold text-teal-700 hover:underline">See all <ArrowRight className="h-4 w-4" /></Link>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">{d.labs.map((l) => <LabCard key={l.id} lab={l} />)}</div>
        </div>
        <WarningsCard warnings={d.warnings} />
      </div>
    </>
  );
}

/* ------------------------------ faculty ------------------------------ */
function FacultyDash({ d }) {
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <StatCard icon={FlaskConical} label="Total laboratories" value={d.stats.total_labs} to="/labs" />
        <StatCard icon={DoorOpen} label="Available laboratories" value={d.stats.available_labs} tone="green" to="/availability" />
        <StatCard icon={DoorClosed} label="Occupied laboratories" value={d.stats.occupied_labs} tone="blue" to="/availability" />
        <StatCard icon={ClipboardList} label="My active bookings" value={d.stats.my_active_bookings} tone="teal" hint="Pending + approved" to="/bookings" />
        <StatCard icon={CalendarCheck} label="Upcoming bookings" value={d.stats.upcoming_bookings} tone="navy" hint="Approved & ahead" to="/bookings" />
        <StatCard icon={Hammer} label="Under maintenance" value={d.stats.maintenance_labs} tone="red" to="/warnings" />
      </div>
      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2" title="My upcoming bookings" action={<Link to="/book" className="btn btn-teal btn-sm"><FilePlus2 className="h-4 w-4" />New booking</Link>}>
          {d.upcoming.length === 0
            ? <EmptyState icon={CalendarClock} title="No upcoming bookings" hint="Book a laboratory for your next practical session." action={<Link to="/book" className="btn btn-primary">Book a lab</Link>} />
            : (
              <ul className="-my-3 divide-y divide-slate-100">
                {d.upcoming.map((b) => (
                  <li key={b.id} className="flex flex-wrap items-center gap-3 py-3">
                    <div className="flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-xl bg-navy-50 text-navy-800">
                      <span className="text-[10px] font-semibold uppercase">{fmtDate(b.booking_date).split(',')[0]}</span>
                      <span className="font-display text-base font-semibold leading-none">{b.booking_date.slice(8)}</span>
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-navy-900">{b.lab_name} <span className="font-normal text-slate-500">({b.lab_block})</span></p>
                      <p className="truncate text-xs text-slate-500">{fmtRange(b.start_time, b.end_time)} &middot; {b.purpose}</p>
                    </div>
                    <BookingBadge status={b.status} />
                  </li>
                ))}
              </ul>
            )}
        </Card>
        <Card title="Recent notifications" action={<Link to="/warnings?tab=notifications" className="text-xs font-semibold text-teal-700 hover:underline">View all</Link>}>
          {d.notifications.length === 0
            ? <EmptyState icon={Bell} title="Nothing yet" hint="Booking decisions and lab alerts show up here." />
            : (
              <ul className="-my-3 divide-y divide-slate-100">
                {d.notifications.map((n) => {
                  const m = notificationMeta(n.type);
                  return (
                    <li key={n.id} className="flex gap-3 py-3">
                      <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${m.cls}`}><m.icon className="h-[18px] w-[18px]" /></span>
                      <div className="min-w-0"><p className="truncate text-sm font-semibold text-navy-900">{n.title}</p>
                        <p className="line-clamp-2 text-xs text-slate-500">{n.message}</p><p className="mt-0.5 text-[11px] text-slate-400">{timeAgo(n.created_at)}</p></div>
                    </li>
                  );
                })}
              </ul>
            )}
        </Card>
      </div>
      <div className="mt-6"><WarningsCard warnings={d.warnings} /></div>
    </>
  );
}

/* ------------------------------ lab staff ------------------------------ */
function StaffDash({ d }) {
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <StatCard icon={FlaskConical} label="Assigned labs" value={d.stats.assigned_labs} to="/labs" />
        <StatCard icon={AlertTriangle} label="Active defects" value={d.stats.active_defects} tone="orange" to="/defects" />
        <StatCard icon={CheckCircle2} label="Resolved defects" value={d.stats.resolved_defects} tone="green" to="/defects" />
        <StatCard icon={Hammer} label="Under maintenance" value={d.stats.maintenance_labs} tone="red" to="/labs" />
        <StatCard icon={CalendarClock} label="Upcoming bookings" value={d.stats.upcoming_bookings} tone="blue" to="/availability" />
      </div>
      {d.stats.active_defects > 0 && (
        <div className="mt-6 rounded-2xl border border-orange-200 bg-gradient-to-r from-orange-50 to-amber-50 p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-orange-100 text-orange-600"><AlertTriangle className="h-6 w-6" /></span>
              <div><p className="font-display text-base font-semibold text-orange-900">{d.stats.active_defects} active {d.stats.active_defects === 1 ? 'defect needs' : 'defects need'} attention</p>
                <p className="text-sm text-orange-800/80">Affected laboratories are flagged below.</p></div>
            </div>
            <Link to="/defects" className="btn btn-primary btn-sm">Manage defects</Link>
          </div>
          <ul className="mt-4 grid gap-2 md:grid-cols-2">
            {d.active_defects.map((x) => (
              <li key={x.id} className="flex items-center gap-3 rounded-xl bg-white/80 px-3.5 py-2.5 ring-1 ring-orange-100">
                <PriorityBadge priority={x.priority} />
                <div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold text-navy-900">{x.equipment_name} - {x.lab_name}</p>
                  <p className="truncate text-xs text-slate-500">{x.description}</p></div>
                <DefectBadge status={x.status} />
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <div className="mb-3 flex items-center justify-between"><h2 className="text-lg font-semibold">My laboratories</h2>
            <Link to="/defects/report" className="btn btn-teal btn-sm"><Bug className="h-4 w-4" />Report defect</Link></div>
          {d.labs.length === 0 ? <Card><EmptyState icon={FlaskConical} title="No laboratories assigned" hint="Ask the administrator to assign laboratories to you." /></Card>
            : <div className="grid gap-4 sm:grid-cols-2">{d.labs.map((l) => <LabCard key={l.id} lab={l} />)}</div>}
        </div>
        <Card title="Upcoming lab bookings" subtitle="Next 14 days">
          {d.upcoming.length === 0 ? <EmptyState icon={CalendarClock} title="No upcoming bookings" />
            : <ul className="-my-3 divide-y divide-slate-100">{d.upcoming.map((b) => (
              <li key={b.id} className="py-3"><p className="text-sm font-semibold text-navy-900">{b.lab_name}</p>
                <p className="text-xs text-slate-500">{fmtDateShort(b.booking_date)} &middot; {fmtRange(b.start_time, b.end_time)}</p>
                <p className="text-xs text-slate-500">{b.faculty_name} - {b.subject}</p></li>))}</ul>}
        </Card>
      </div>
    </>
  );
}

/* ------------------------------ admin ------------------------------ */
const DEFECT_COLORS = { reported: '#f97316', under_maintenance: '#2563eb', resolved: '#10b981' };
const DEFECT_LABELS = { reported: 'Reported', under_maintenance: 'Under maintenance', resolved: 'Resolved' };

function AdminDash({ d }) {
  const pie = d.defectStatus.map((x) => ({ name: DEFECT_LABELS[x.status], value: Number(x.count), key: x.status }));
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <StatCard icon={Users} label="Total users" value={d.stats.total_users} to="/users" />
        <StatCard icon={FlaskConical} label="Total laboratories" value={d.stats.total_labs} tone="teal" to="/manage/labs" />
        <StatCard icon={ClipboardList} label="Total bookings" value={d.stats.total_bookings} tone="blue" to="/bookings" />
        <StatCard icon={DoorOpen} label="Available laboratories" value={d.stats.available_labs} tone="green" to="/availability" />
        <StatCard icon={AlertTriangle} label="Active defects" value={d.stats.active_defects} tone="orange" to="/defects" />
        <StatCard icon={Hammer} label="Labs under maintenance" value={d.stats.maintenance_labs} tone="red" to="/manage/labs" />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2" title="Bookings - last 7 days" subtitle="Approved and pending bookings per day">
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={d.trend} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                <defs><linearGradient id="g1" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#08bfae" stopOpacity={0.35} /><stop offset="100%" stopColor="#08bfae" stopOpacity={0} /></linearGradient></defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fontSize: 12, fill: '#64748b' }} />
                <YAxis allowDecimals={false} tickLine={false} axisLine={false} tick={{ fontSize: 12, fill: '#64748b' }} />
                <Tooltip contentStyle={{ borderRadius: 12, border: '1px solid #e2e8f0', boxShadow: '0 8px 24px rgba(0,0,0,.08)' }} />
                <Area type="monotone" dataKey="bookings" name="Bookings" stroke="#029a8f" strokeWidth={2.5} fill="url(#g1)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Card>
        <Card title="Defects by status">
          {pie.every((p) => p.value === 0) ? <EmptyState icon={CheckCircle2} title="No defects recorded" /> : (
            <>
              <div className="h-48">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart><Pie data={pie} dataKey="value" nameKey="name" innerRadius={52} outerRadius={78} paddingAngle={3} strokeWidth={0}>
                    {pie.map((p) => <Cell key={p.key} fill={DEFECT_COLORS[p.key]} />)}</Pie><Tooltip /></PieChart>
                </ResponsiveContainer>
              </div>
              <ul className="mt-2 space-y-1.5 text-sm">{pie.map((p) => (
                <li key={p.key} className="flex items-center justify-between"><span className="flex items-center gap-2 text-slate-600"><span className="h-2.5 w-2.5 rounded-full" style={{ background: DEFECT_COLORS[p.key] }} />{p.name}</span>
                  <span className="font-semibold text-navy-900">{p.value}</span></li>))}</ul>
            </>
          )}
        </Card>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card title="Pending booking approvals" subtitle={`${d.stats.pending_approvals} waiting`} action={<Link to="/bookings?status=pending" className="text-xs font-semibold text-teal-700 hover:underline">Review all</Link>}>
          {d.pending.length === 0 ? <EmptyState icon={ClipboardCheck} title="All caught up" hint="No booking requests are waiting for approval." />
            : <ul className="-my-3 divide-y divide-slate-100">{d.pending.map((b) => (
              <li key={b.id} className="flex items-center gap-3 py-3">
                <div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold text-navy-900">{b.lab_name}</p>
                  <p className="truncate text-xs text-slate-500">{b.faculty_name} &middot; {fmtDateShort(b.booking_date)}, {fmtRange(b.start_time, b.end_time)}</p></div>
                <Link to={`/bookings?status=pending&q=${encodeURIComponent(b.faculty_name)}`} className="btn btn-secondary btn-sm">Review</Link></li>))}</ul>}
        </Card>
        <WarningsCard warnings={d.warnings} />
      </div>
    </>
  );
}

export default function Dashboard() {
  const { user } = useAuth();
  const state = useAsync(() => api('/dashboard'), []);
  const subtitles = {
    student: 'Browse laboratory availability and warnings.',
    faculty: 'Plan your lab sessions and track your bookings.',
    lab_staff: 'Keep your laboratories running smoothly.',
    admin: 'Overview of laboratories, bookings and equipment health.',
  };
  return (
    <>
      <PageHeader title={`${greeting()}, ${user.name.replace(/^(Dr|Prof)\.?\s+/i, '').split(' ')[0]}`} subtitle={subtitles[user.role]} icon={user.role === 'admin' ? Building2 : user.role === 'lab_staff' ? Wrench : FlaskConical} />
      <Async state={state} skeleton={<DashSkeleton />}>
        {(d) => ({ student: <StudentDash d={d} />, faculty: <FacultyDash d={d} />, lab_staff: <StaffDash d={d} />, admin: <AdminDash d={d} /> }[d.role])}
      </Async>
    </>
  );
}
