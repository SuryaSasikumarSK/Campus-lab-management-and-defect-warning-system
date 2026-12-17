import { Link, useParams } from 'react-router-dom';
import { AlertTriangle, ArrowLeft, CalendarDays, FilePlus2, MapPin, ShieldAlert, User, Users } from 'lucide-react';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useAsync } from '../hooks';
import { Alert, Async, Badge, Card, DefectBadge, EmptyState, EquipmentBadge, LabStatusBadge, PageHeader, PriorityBadge } from '../components/ui';
import { fmtDate, fmtRange, fmtDateShort } from '../lib';
import { BookingBadge } from '../components/ui';

export default function LabDetail() {
  const { id } = useParams();
  const { user } = useAuth();
  const state = useAsync(() => api(`/labs/${id}`), [id]);

  return (
    <Async state={state}>
      {({ lab, equipment, defects, schedule, maintenance_active: maint }) => (
        <>
          <PageHeader
            title={lab.name}
            subtitle={lab.description}
            actions={(
              <>
                <Link to="/labs" className="btn btn-secondary"><ArrowLeft className="h-4 w-4" />Back</Link>
                <Link to={`/calendar?lab=${lab.id}`} className="btn btn-secondary"><CalendarDays className="h-4 w-4" />Calendar</Link>
                {user.role === 'faculty' && !maint && <Link to={`/book?lab=${lab.id}`} className="btn btn-teal"><FilePlus2 className="h-4 w-4" />Book this lab</Link>}
              </>
            )}
          />
          {maint && (
            <Alert tone="error" title="This laboratory is under maintenance" className="mb-6">
              It cannot be booked until it is back in service.
            </Alert>
          )}
          <div className="grid gap-6 lg:grid-cols-3">
            <div className="space-y-6 lg:col-span-2">
              <Card title="Equipment" subtitle={`${equipment.length} item${equipment.length === 1 ? '' : 's'} registered`} pad={false}>
                {equipment.length === 0 ? <EmptyState title="No equipment listed" hint="Equipment added by the administrator will appear here." /> : (
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[480px]">
                      <thead className="bg-slate-50"><tr><th className="th">Equipment</th><th className="th">ID</th><th className="th">Category</th><th className="th">Status</th></tr></thead>
                      <tbody className="divide-y divide-slate-100">
                        {equipment.map((e) => (
                          <tr key={e.id}>
                            <td className="td font-medium text-navy-900">{e.name}</td>
                            <td className="td font-mono text-xs text-slate-500">{e.equipment_code}</td>
                            <td className="td text-slate-500">{e.category || '-'}</td>
                            <td className="td"><EquipmentBadge status={e.status} /></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </Card>
              <Card title="Schedule - next 7 days" subtitle="Booked and pending time slots" pad={false}>
                {schedule.length === 0 ? <EmptyState icon={CalendarDays} title="Nothing scheduled" hint="This laboratory is free for the coming week." /> : (
                  <ul className="divide-y divide-slate-100">
                    {schedule.map((s) => (
                      <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 sm:px-6">
                        <div>
                          <p className="text-sm font-semibold text-navy-900">{fmtDate(s.booking_date)}</p>
                          <p className="text-sm text-slate-500">{fmtRange(s.start_time, s.end_time)}{s.subject ? ` - ${s.subject}` : ''}{s.faculty_name ? ` (${s.faculty_name})` : ''}</p>
                        </div>
                        <BookingBadge status={s.status} />
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
            </div>
            <div className="space-y-6">
              <Card title="Lab details">
                <dl className="space-y-3.5 text-sm">
                  <div className="flex items-center justify-between"><dt className="text-slate-500">Status</dt><dd><LabStatusBadge status={maint ? 'maintenance' : lab.current_status} /></dd></div>
                  <div className="flex items-center justify-between"><dt className="flex items-center gap-2 text-slate-500"><MapPin className="h-4 w-4" />Block</dt><dd className="font-medium text-navy-900">{lab.block}</dd></div>
                  {lab.location && <div className="flex items-center justify-between"><dt className="text-slate-500">Location</dt><dd className="font-medium text-navy-900">{lab.location}</dd></div>}
                  <div className="flex items-center justify-between"><dt className="flex items-center gap-2 text-slate-500"><Users className="h-4 w-4" />Capacity</dt><dd className="font-medium text-navy-900">{lab.capacity} seats</dd></div>
                  {lab.staff_name && <div className="flex items-center justify-between"><dt className="flex items-center gap-2 text-slate-500"><User className="h-4 w-4" />Lab in-charge</dt><dd className="font-medium text-navy-900">{lab.staff_name}</dd></div>}
                </dl>
              </Card>
              <Card title="Defect warnings" subtitle="Unresolved issues in this lab">
                {defects.length === 0 ? <p className="flex items-center gap-2 text-sm text-emerald-700"><ShieldAlert className="h-4 w-4" />No active defects.</p> : (
                  <ul className="space-y-3">
                    {defects.map((d) => (
                      <li key={d.id} className="rounded-xl border border-slate-200 p-3">
                        <div className="flex items-start justify-between gap-2">
                          <p className="flex items-center gap-1.5 text-sm font-semibold text-navy-900"><AlertTriangle className="h-4 w-4 text-orange-500" />{d.equipment_name}</p>
                          <PriorityBadge priority={d.priority} />
                        </div>
                        <p className="mt-1 text-sm text-slate-500">{d.description}</p>
                        <div className="mt-2 flex items-center justify-between text-xs text-slate-400"><span>Reported {fmtDateShort(d.reported_date)}</span><DefectBadge status={d.status} /></div>
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
            </div>
          </div>
        </>
      )}
    </Async>
  );
}
