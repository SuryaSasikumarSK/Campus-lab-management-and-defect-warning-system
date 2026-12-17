import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, ClipboardList, FilePlus2, Search, X } from 'lucide-react';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useAsync, useDebounced } from '../hooks';
import { Async, BookingBadge, Card, ConfirmDialog, EmptyState, Field, Modal, PageHeader, Segmented, Spinner } from '../components/ui';
import { fmtDate, fmtRange } from '../lib';

const FACULTY_TABS = [
  { value: 'upcoming', label: 'Upcoming' }, { value: 'pending', label: 'Pending' }, { value: 'approved', label: 'Approved' },
  { value: 'rejected', label: 'Rejected' }, { value: 'history', label: 'History' },
];
const ADMIN_TABS = [
  { value: 'pending', label: 'Pending approval' }, { value: 'upcoming', label: 'Upcoming' }, { value: 'history', label: 'History' }, { value: 'all', label: 'All' },
];

export default function Bookings() {
  const { user } = useAuth();
  const toast = useToast();
  const isAdmin = user.role === 'admin';
  const tabs = isAdmin ? ADMIN_TABS : FACULTY_TABS;
  const [tab, setTab] = useState(tabs[0].value);
  const [q, setQ] = useState('');
  const [date, setDate] = useState('');
  const [labId, setLabId] = useState('');
  const [facultyId, setFacultyId] = useState('');
  const [action, setAction] = useState(null); // { type, booking }
  const [text, setText] = useState('');
  const [textErr, setTextErr] = useState('');
  const [busy, setBusy] = useState(false);
  const dq = useDebounced(q);

  const labs = useAsync(() => (isAdmin ? api('/labs') : Promise.resolve(null)), []);
  const faculty = useAsync(() => (isAdmin ? api('/users', { params: { role: 'faculty' } }) : Promise.resolve(null)), []);

  const query = () => {
    const p = { q: dq, date, lab_id: labId, faculty_id: facultyId };
    if (['pending', 'approved', 'rejected'].includes(tab) && !isAdmin) p.status = tab;
    if (tab === 'pending' && isAdmin) { p.status = 'pending'; p.tab = 'upcoming'; }
    if (tab === 'upcoming') p.tab = 'upcoming';
    if (tab === 'history') p.tab = 'history';
    if (tab === 'approved' || tab === 'rejected') p.tab = undefined;
    return api('/bookings', { params: p });
  };
  const list = useAsync(query, [tab, dq, date, labId, facultyId]);

  const open = (type, booking) => { setAction({ type, booking }); setText(''); setTextErr(''); };
  const close = () => !busy && setAction(null);

  const run = async () => {
    const { type, booking } = action;
    const needsText = type === 'reject' || (type === 'cancel' && isAdmin);
    if (needsText && text.trim().length < 3) { setTextErr('Please enter a short reason (at least 3 characters).'); return; }
    setBusy(true);
    try {
      if (type === 'approve') await api(`/bookings/${booking.id}/approve`, { method: 'PATCH', body: { remarks: text } });
      if (type === 'reject') await api(`/bookings/${booking.id}/reject`, { method: 'PATCH', body: { remarks: text } });
      if (type === 'cancel') await api(`/bookings/${booking.id}/cancel`, { method: 'PATCH', body: { reason: text } });
      toast.success({ approve: 'Booking approved. The faculty member has been notified.', reject: 'Booking rejected.', cancel: 'Booking cancelled.' }[type]);
      setAction(null);
      list.reload(true);
    } catch (ex) { toast.error(ex.message); list.reload(true); setAction(null); }
    setBusy(false);
  };

  const filtersOn = q || date || labId || facultyId;

  return (
    <>
      <PageHeader
        icon={ClipboardList}
        title={isAdmin ? 'Booking management' : 'My bookings'}
        subtitle={isAdmin ? 'Review requests, approve or reject them, and manage the full booking history.' : 'Track your requests and cancel bookings you no longer need.'}
        actions={!isAdmin && <Link to="/book" className="btn btn-teal"><FilePlus2 className="h-4 w-4" />New booking</Link>}
      />
      <Card pad={false}>
        <div className="space-y-4 border-b border-slate-100 p-4 sm:p-5">
          <Segmented value={tab} onChange={setTab} options={tabs} />
          <div className={`grid gap-3 sm:grid-cols-2 ${isAdmin ? 'lg:grid-cols-4' : 'lg:grid-cols-2'}`}>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input className="input pl-10" placeholder="Search purpose, lab or faculty" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search bookings" />
            </div>
            <input type="date" className="input" value={date} onChange={(e) => setDate(e.target.value)} aria-label="Filter by date" />
            {isAdmin && (
              <>
                <select className="input" value={facultyId} onChange={(e) => setFacultyId(e.target.value)} aria-label="Filter by faculty">
                  <option value="">All faculty</option>
                  {(faculty.data?.users || []).map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
                </select>
                <select className="input" value={labId} onChange={(e) => setLabId(e.target.value)} aria-label="Filter by laboratory">
                  <option value="">All laboratories</option>
                  {(labs.data?.labs || []).map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
                </select>
              </>
            )}
          </div>
          {filtersOn && <button className="text-xs font-semibold text-teal-700 hover:underline" onClick={() => { setQ(''); setDate(''); setLabId(''); setFacultyId(''); }}>Clear filters</button>}
        </div>

        <Async state={list}>
          {({ bookings }) => bookings.length === 0 ? (
            <EmptyState icon={ClipboardList} title="No bookings here" hint={filtersOn ? 'Nothing matches your filters.' : isAdmin ? 'There are no bookings in this view.' : 'When you book a lab it will show up here.'}
              action={!isAdmin && !filtersOn && <Link to="/book" className="btn btn-primary">Book a lab</Link>} />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px]">
                <thead className="bg-slate-50">
                  <tr><th className="th">Laboratory</th><th className="th">Date &amp; time</th>{isAdmin && <th className="th">Faculty</th>}<th className="th">Purpose</th><th className="th">Status</th><th className="th text-right">Actions</th></tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {bookings.map((b) => (
                    <tr key={b.id} className="align-top hover:bg-slate-50/60">
                      <td className="td"><p className="font-semibold text-navy-900">{b.lab_name}</p><p className="text-xs text-slate-500">{b.lab_block}</p></td>
                      <td className="td whitespace-nowrap"><p className="font-medium text-navy-900">{fmtDate(b.booking_date)}</p><p className="text-xs text-slate-500">{fmtRange(b.start_time, b.end_time)}</p></td>
                      {isAdmin && <td className="td"><p className="font-medium text-navy-900">{b.faculty_name}</p><p className="text-xs text-slate-500">{b.faculty_department}</p></td>}
                      <td className="td max-w-xs">
                        <p className="text-slate-700">{b.purpose}</p>
                        <p className="text-xs text-slate-500">{b.subject}</p>
                        {b.admin_remarks && <p className="mt-1 text-xs text-slate-500">Remarks: {b.admin_remarks}</p>}
                        {b.cancel_reason && <p className="mt-1 text-xs text-slate-500">Reason: {b.cancel_reason}</p>}
                      </td>
                      <td className="td"><BookingBadge status={b.status} /></td>
                      <td className="td">
                        <div className="flex justify-end gap-2">
                          {isAdmin && b.status === 'pending' && b.is_upcoming && (
                            <>
                              <button className="btn btn-success btn-sm" onClick={() => open('approve', b)}><Check className="h-4 w-4" />Approve</button>
                              <button className="btn btn-secondary btn-sm" onClick={() => open('reject', b)}><X className="h-4 w-4" />Reject</button>
                            </>
                          )}
                          {b.is_upcoming && <button className="btn btn-secondary btn-sm !text-rose-600" onClick={() => open('cancel', b)}>Cancel</button>}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Async>
      </Card>

      {action && action.type === 'cancel' && !isAdmin && (
        <ConfirmDialog open onClose={close} onConfirm={run} busy={busy} title="Cancel this booking?" confirmLabel="Yes, cancel booking"
          message={`${action.booking.lab_name} on ${fmtDate(action.booking.booking_date)}, ${fmtRange(action.booking.start_time, action.booking.end_time)}. Other faculty in the block may be told the slot is free.`}>
          <Field label="Reason (optional)" className="mt-4"><input className="input" maxLength={255} value={text} onChange={(e) => setText(e.target.value)} placeholder="e.g. Class rescheduled" /></Field>
        </ConfirmDialog>
      )}
      {action && !(action.type === 'cancel' && !isAdmin) && (
        <Modal open onClose={close} size="sm"
          title={{ approve: 'Approve booking', reject: 'Reject booking', cancel: 'Cancel booking' }[action.type]}
          subtitle={`${action.booking.lab_name} - ${fmtDate(action.booking.booking_date)}, ${fmtRange(action.booking.start_time, action.booking.end_time)} (${action.booking.faculty_name})`}
          footer={(
            <>
              <button className="btn btn-secondary" onClick={close} disabled={busy}>Back</button>
              <button className={`btn ${action.type === 'approve' ? 'btn-success' : 'btn-danger'}`} onClick={run} disabled={busy}>
                {busy && <Spinner />}{{ approve: 'Approve', reject: 'Reject request', cancel: 'Cancel booking' }[action.type]}
              </button>
            </>
          )}>
          <Field label={action.type === 'approve' ? 'Remarks (optional)' : 'Reason'} required={action.type !== 'approve'} error={textErr}>
            <textarea rows={3} className={`input ${textErr ? 'input-error' : ''}`} value={text} onChange={(e) => { setText(e.target.value); setTextErr(''); }} placeholder={action.type === 'approve' ? 'Add a note for the faculty member' : 'Tell the faculty member why'} />
          </Field>
        </Modal>
      )}
    </>
  );
}
