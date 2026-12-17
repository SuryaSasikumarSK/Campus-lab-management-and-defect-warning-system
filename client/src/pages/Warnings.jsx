import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Bell, CheckCheck, CheckCircle2, ShieldAlert, Trash2 } from 'lucide-react';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useAsync } from '../hooks';
import { Async, Badge, Card, DefectBadge, EmptyState, PageHeader, PriorityBadge, Segmented } from '../components/ui';
import { notificationMeta } from '../components/notificationMeta';
import { CATEGORIES, fmtDate, fmtDateShort, fmtTime, timeAgo } from '../lib';

function WarningsTab() {
  const state = useAsync(() => api('/defects/warnings'), []);
  return (
    <Async state={state}>
      {({ labs_under_maintenance: labs, defects }) => (
        <div className="space-y-6">
          <Card title="Laboratories under maintenance" subtitle="These labs cannot be booked right now" pad={false}>
            {labs.length === 0 ? <EmptyState icon={CheckCircle2} title="No lab is under maintenance" hint="All laboratories are open." /> : (
              <ul className="divide-y divide-slate-100">
                {labs.map((l) => (
                  <li key={l.lab_id} className="flex items-start gap-3 px-5 py-4 sm:px-6">
                    <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-rose-50 text-rose-600"><ShieldAlert className="h-[18px] w-[18px]" /></span>
                    <div>
                      <p className="text-sm font-semibold text-navy-900">{l.lab_name} <span className="font-normal text-slate-500">({l.block})</span></p>
                      <p className="text-sm text-slate-500">{l.message}{l.since ? ` Since ${fmtDateShort(l.since)}.` : ''}</p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <Card title="Equipment defect warnings" subtitle={`${defects.length} unresolved issue${defects.length === 1 ? '' : 's'}`} pad={false}>
            {defects.length === 0 ? <EmptyState icon={CheckCircle2} title="No active defects" hint="All equipment is reported as working." /> : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[720px]">
                  <thead className="bg-slate-50"><tr><th className="th">Laboratory</th><th className="th">Equipment</th><th className="th">Reported issue</th><th className="th">Severity</th><th className="th">Status</th><th className="th">Reported</th></tr></thead>
                  <tbody className="divide-y divide-slate-100">
                    {defects.map((d) => (
                      <tr key={d.id} className="align-top">
                        <td className="td"><p className="font-semibold text-navy-900">{d.lab_name}</p><p className="text-xs text-slate-500">{d.block}</p></td>
                        <td className="td">{d.equipment_name}</td>
                        <td className="td max-w-sm"><p className="text-slate-700">{d.description}</p><p className="text-xs text-slate-400">{CATEGORIES[d.category]}</p></td>
                        <td className="td"><PriorityBadge priority={d.severity} /></td>
                        <td className="td"><DefectBadge status={d.status} /></td>
                        <td className="td whitespace-nowrap text-slate-500">{fmtDateShort(d.reported_date)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </div>
      )}
    </Async>
  );
}

function NotificationsTab() {
  const toast = useToast();
  const [filter, setFilter] = useState('all');
  const state = useAsync(() => api('/notifications', { params: { limit: 100 } }), []);

  const read = async (n) => {
    if (n.is_read) return;
    try { await api(`/notifications/${n.id}/read`, { method: 'PATCH' }); state.reload(true); } catch (e) { toast.error(e.message); }
  };
  const markAll = async () => { try { await api('/notifications/read-all', { method: 'PATCH' }); toast.success('All notifications marked as read.'); state.reload(true); } catch (e) { toast.error(e.message); } };
  const remove = async (n) => { try { await api(`/notifications/${n.id}`, { method: 'DELETE' }); state.reload(true); } catch (e) { toast.error(e.message); } };

  return (
    <Async state={state}>
      {({ notifications, unread }) => {
        const list = filter === 'unread' ? notifications.filter((n) => !n.is_read) : notifications;
        return (
          <Card pad={false}>
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-4 sm:px-6">
              <Segmented value={filter} onChange={setFilter} options={[{ value: 'all', label: 'All' }, { value: 'unread', label: 'Unread', count: unread }]} />
              <button className="btn btn-secondary btn-sm" onClick={markAll} disabled={!unread}><CheckCheck className="h-4 w-4" />Mark all as read</button>
            </div>
            {list.length === 0 ? <EmptyState icon={Bell} title={filter === 'unread' ? 'No unread notifications' : 'No notifications yet'} hint="Booking decisions, newly free slots and maintenance alerts will appear here." /> : (
              <ul className="divide-y divide-slate-100">
                {list.map((n) => {
                  const m = notificationMeta(n.type);
                  const slot = n.type === 'slot_available' && n.meta;
                  return (
                    <li key={n.id} onClick={() => read(n)} className={`flex gap-3 px-4 py-4 sm:px-6 ${n.is_read ? '' : 'cursor-pointer bg-teal-50/40'}`}>
                      <span className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${m.cls}`}><m.icon className="h-5 w-5" /></span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-3">
                          <p className="text-sm font-semibold text-navy-900">{n.title}{!n.is_read && <span className="ml-2 inline-block h-2 w-2 rounded-full bg-teal-500 align-middle" />}</p>
                          <span className="shrink-0 text-xs text-slate-400">{timeAgo(n.created_at)}</span>
                        </div>
                        <p className="mt-0.5 text-sm text-slate-600">{n.message}</p>
                        {slot && (
                          <div className="mt-2 grid gap-x-6 gap-y-1 rounded-xl border border-teal-200 bg-white p-3 text-xs sm:grid-cols-2">
                            <span><b className="text-slate-500">Laboratory:</b> {n.meta.lab_name}</span>
                            <span><b className="text-slate-500">Block:</b> {n.meta.block}</span>
                            <span><b className="text-slate-500">Available date:</b> {fmtDate(n.meta.available_date)}</span>
                            <span><b className="text-slate-500">Available time:</b> {fmtTime(n.meta.available_from)} - {fmtTime(n.meta.available_to)}</span>
                            <span className="sm:col-span-2"><b className="text-slate-500">Cancellation:</b> {n.meta.cancellation}{n.meta.reason ? ` - ${n.meta.reason}` : ''}</span>
                          </div>
                        )}
                      </div>
                      <button onClick={(e) => { e.stopPropagation(); remove(n); }} className="self-start rounded-lg p-1.5 text-slate-300 hover:bg-rose-50 hover:text-rose-500" aria-label="Delete notification"><Trash2 className="h-4 w-4" /></button>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>
        );
      }}
    </Async>
  );
}

export default function Warnings() {
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const canNotify = user.role !== 'student';
  const tab = canNotify && params.get('tab') === 'notifications' ? 'notifications' : 'warnings';
  return (
    <>
      <PageHeader icon={ShieldAlert} title="Warnings & alerts" subtitle={canNotify ? 'Defect and maintenance warnings, plus your notifications.' : 'Current defect and maintenance warnings across the laboratories.'} />
      {canNotify && (
        <div className="mb-6">
          <Segmented value={tab} onChange={(v) => setParams(v === 'warnings' ? {} : { tab: v })} options={[{ value: 'warnings', label: 'Defect warnings' }, { value: 'notifications', label: 'Notifications' }]} />
        </div>
      )}
      {tab === 'warnings' ? <WarningsTab /> : <NotificationsTab />}
    </>
  );
}
