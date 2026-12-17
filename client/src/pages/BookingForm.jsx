import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CalendarPlus, CheckCircle2, ClipboardList } from 'lucide-react';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useAsync } from '../hooks';
import { Alert, Card, Field, Loading, PageHeader, PriorityBadge, Spinner, DefectBadge } from '../components/ui';
import { fmtDate, fmtRange, fmtTime, timeOptions, todayStr } from '../lib';

const EMPTY = { purpose: '', subject: '' };

export default function BookingForm() {
  const { user, config } = useAuth();
  const toast = useToast();
  const [params] = useSearchParams();
  const labs = useAsync(() => api('/labs'), []);
  const [f, setF] = useState({ lab_id: params.get('lab') || '', booking_date: params.get('date') || todayStr(), start_time: params.get('start') || '', end_time: params.get('end') || '', ...EMPTY, subject: user.department || '' });
  const [errors, setErrors] = useState({});
  const [check, setCheck] = useState(null);
  const [checking, setChecking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(null);
  const times = timeOptions(config.open_time, config.close_time, config.slot_minutes);
  const set = (k, v) => { setF((s) => ({ ...s, [k]: v })); setErrors((e) => ({ ...e, [k]: undefined })); };

  // default end = start + 1h when a start time arrives from another page
  useEffect(() => {
    if (f.start_time && !f.end_time) {
      const i = times.indexOf(f.start_time);
      const next = times[i + Math.round(60 / config.slot_minutes)];
      if (next) setF((s) => ({ ...s, end_time: next }));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // live conflict / maintenance / defect check
  useEffect(() => {
    if (!f.lab_id || !f.booking_date) { setCheck(null); return undefined; }
    let alive = true;
    setChecking(true);
    const t = setTimeout(async () => {
      try {
        const r = await api('/bookings/check', { params: { lab_id: f.lab_id, date: f.booking_date, start: f.start_time, end: f.end_time } });
        if (alive) setCheck(r);
      } catch { if (alive) setCheck(null); }
      if (alive) setChecking(false);
    }, 250);
    return () => { alive = false; clearTimeout(t); };
  }, [f.lab_id, f.booking_date, f.start_time, f.end_time]);

  const validate = () => {
    const e = {};
    if (!f.lab_id) e.lab_id = 'Select a laboratory.';
    if (!f.booking_date) e.booking_date = 'Choose a date.';
    else if (f.booking_date < todayStr()) e.booking_date = 'You cannot book a date in the past.';
    if (!f.start_time) e.start_time = 'Select a start time.';
    if (!f.end_time) e.end_time = 'Select an end time.';
    else if (f.start_time && f.end_time <= f.start_time) e.end_time = 'End time must be after the start time.';
    if (f.purpose.trim().length < 5) e.purpose = 'Describe the purpose (at least 5 characters).';
    if (f.subject.trim().length < 2) e.subject = 'Enter the subject or department.';
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const submit = async (ev) => {
    ev.preventDefault();
    if (!validate()) return;
    setBusy(true);
    try {
      const r = await api('/bookings', { method: 'POST', body: { ...f, lab_id: Number(f.lab_id) } });
      setDone(r.booking);
      toast.success(r.message);
    } catch (ex) {
      toast.error(ex.message);
      setCheck((c) => ({ ...(c || {}), problem: ex.details?.code ? { code: ex.details.code, message: ex.message } : c?.problem, can_book: false }));
    }
    setBusy(false);
  };

  if (done) {
    return (
      <div className="mx-auto max-w-xl">
        <Card>
          <div className="flex flex-col items-center py-4 text-center">
            <span className="mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-emerald-50 text-emerald-500"><CheckCircle2 className="h-9 w-9" /></span>
            <h1 className="text-xl font-semibold">Booking request submitted</h1>
            <p className="mt-1 text-sm text-slate-500">Your request is pending approval by the HOD. You will be notified when it is reviewed.</p>
            <dl className="mt-6 w-full divide-y divide-slate-100 rounded-xl border border-slate-200 text-left text-sm">
              {[['Booking ID', `#${done.id}`], ['Laboratory', `${done.lab_name} (${done.lab_block})`], ['Date', fmtDate(done.booking_date)], ['Time', fmtRange(done.start_time, done.end_time)], ['Purpose', done.purpose], ['Subject / Dept.', done.subject], ['Status', 'Pending approval']].map(([k, v]) => (
                <div key={k} className="flex justify-between gap-4 px-4 py-2.5"><dt className="text-slate-500">{k}</dt><dd className="text-right font-medium text-navy-900">{v}</dd></div>
              ))}
            </dl>
            <div className="mt-6 flex flex-wrap justify-center gap-2">
              <Link to="/bookings" className="btn btn-primary"><ClipboardList className="h-4 w-4" />View my bookings</Link>
              <button className="btn btn-secondary" onClick={() => { setDone(null); setF((s) => ({ ...s, ...EMPTY, start_time: '', end_time: '' })); }}>Book another</button>
            </div>
          </div>
        </Card>
      </div>
    );
  }

  const selectable = (labs.data?.labs || []);
  const blocked = check && check.problem;
  const warnings = check?.warnings || [];

  return (
    <>
      <PageHeader icon={CalendarPlus} title="Book a laboratory" subtitle="Choose a lab and a time. Conflicts and maintenance are checked before you submit." />
      <form onSubmit={submit} noValidate className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2" title="Booking details">
          {labs.loading ? <Loading /> : (
            <div className="grid gap-5 sm:grid-cols-2">
              <Field label="Laboratory" required error={errors.lab_id} className="sm:col-span-2">
                <select className={`input ${errors.lab_id ? 'input-error' : ''}`} value={f.lab_id} onChange={(e) => set('lab_id', e.target.value)}>
                  <option value="">Select a laboratory</option>
                  {selectable.map((l) => <option key={l.id} value={l.id}>{l.name} - {l.block}{l.status === 'maintenance' ? ' (under maintenance)' : ''}</option>)}
                </select>
              </Field>
              <Field label="Date" required error={errors.booking_date}>
                <input type="date" className={`input ${errors.booking_date ? 'input-error' : ''}`} min={todayStr()} value={f.booking_date} onChange={(e) => set('booking_date', e.target.value)} />
              </Field>
              <div className="hidden sm:block" />
              <Field label="Start time" required error={errors.start_time}>
                <select className={`input ${errors.start_time ? 'input-error' : ''}`} value={f.start_time} onChange={(e) => set('start_time', e.target.value)}>
                  <option value="">Select start</option>
                  {times.slice(0, -1).map((t) => <option key={t} value={t}>{fmtTime(t)}</option>)}
                </select>
              </Field>
              <Field label="End time" required error={errors.end_time}>
                <select className={`input ${errors.end_time ? 'input-error' : ''}`} value={f.end_time} onChange={(e) => set('end_time', e.target.value)}>
                  <option value="">Select end</option>
                  {times.slice(1).map((t) => <option key={t} value={t}>{fmtTime(t)}</option>)}
                </select>
              </Field>
              <Field label="Purpose of booking" required error={errors.purpose} className="sm:col-span-2">
                <textarea rows={3} maxLength={255} className={`input ${errors.purpose ? 'input-error' : ''}`} placeholder="e.g. Data Structures practical - Batch 2" value={f.purpose} onChange={(e) => set('purpose', e.target.value)} />
              </Field>
              <Field label="Subject / Department" required error={errors.subject} className="sm:col-span-2">
                <input className={`input ${errors.subject ? 'input-error' : ''}`} maxLength={120} placeholder="e.g. Computer Science" value={f.subject} onChange={(e) => set('subject', e.target.value)} />
              </Field>
            </div>
          )}
          <div className="mt-6 flex flex-wrap items-center justify-end gap-3 border-t border-slate-100 pt-5">
            <Link to="/dashboard" className="btn btn-secondary">Cancel</Link>
            <button className="btn btn-primary" disabled={busy || !!blocked}>{busy && <Spinner />}Submit booking request</button>
          </div>
        </Card>

        <div className="space-y-4">
          <Card title="Availability check">
            {!f.lab_id ? <p className="text-sm text-slate-500">Select a laboratory to see warnings and availability.</p>
              : checking && !check ? <Loading className="!py-6" label="Checking..." />
                : blocked ? <Alert tone="error" title={{ maintenance: 'Under maintenance', timetable: 'Occupied by a regular class' }[check.problem.code] || 'Time slot not available'}>{check.problem.message}</Alert>
                  : <Alert tone="success" title="No conflicts">{f.start_time && f.end_time ? 'This time slot is free to request.' : 'Pick a start and end time to check the slot.'}</Alert>}
            {f.lab_id && check?.timetable?.length > 0 && (
              <div className="mt-4 border-t border-slate-100 pt-3">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Regular classes this day</p>
                <ul className="mt-1.5 space-y-1 text-sm text-slate-600">
                  {check.timetable.map((x) => <li key={`${x.start_time}-${x.section}-${x.department}`}>{fmtRange(x.start_time, x.end_time)} - {x.department} Section {x.section}{x.subject ? ` (${x.subject})` : ''}</li>)}
                </ul>
              </div>
            )}
          </Card>
          {f.lab_id && (
            <Card title="Defect warnings" subtitle="Check these before you book">
              {warnings.length === 0 ? <p className="text-sm text-emerald-700">No known equipment problems in this lab.</p> : (
                <ul className="space-y-3">
                  {warnings.map((w) => (
                    <li key={w.id} className="rounded-xl border border-orange-200 bg-orange-50/60 p-3 text-sm">
                      <div className="flex items-start justify-between gap-2"><p className="font-semibold text-navy-900">{w.equipment_name}</p><PriorityBadge priority={w.priority} /></div>
                      <p className="mt-0.5 text-slate-600">{w.description}</p>
                      <div className="mt-1.5"><DefectBadge status={w.status} /></div>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          )}
        </div>
      </form>
    </>
  );
}
