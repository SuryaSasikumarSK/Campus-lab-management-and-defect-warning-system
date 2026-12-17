import { useState } from 'react';
import { CalendarClock, Pencil, Plus, Trash2 } from 'lucide-react';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useAsync } from '../hooks';
import { Alert, Async, Badge, Card, ConfirmDialog, EmptyState, Field, Modal, PageHeader, Spinner } from '../components/ui';
import { fmtRange, fmtTime } from '../lib';

const BLANK = { department: '', section: '', lab_id: '', day_of_week: '', start_time: '', end_time: '', subject: '' };

function Time12Input({ value, onChange, error, slotMinutes = 30 }) {
  const toHour = value ? Number(value.slice(0, 2)) : null;
  const hour12 = toHour === null ? '' : (toHour % 12 || 12);
  const period = toHour === null ? 'AM' : (toHour >= 12 ? 'PM' : 'AM');
  const minute = value ? value.slice(3) : '';
  const minuteOptions = [];
  for (let m = 0; m < 60; m += slotMinutes) minuteOptions.push(String(m).padStart(2, '0'));
  if (minute && !minuteOptions.includes(minute)) minuteOptions.push(minute);
  minuteOptions.sort();

  const update = (nextHour, nextMinute, nextPeriod) => {
    if (!nextHour || !nextMinute) {
      onChange('');
      return;
    }
    const hour24 = nextPeriod === 'PM' ? (Number(nextHour) % 12) + 12 : (Number(nextHour) % 12);
    onChange(`${String(hour24).padStart(2, '0')}:${nextMinute}`);
  };

  return (
    <div className="grid grid-cols-[1fr_1fr_1fr] gap-2">
      <select className={`input ${error ? 'input-error' : ''}`} value={hour12} onChange={(e) => update(e.target.value, minute, period)} aria-label="Hour">
        <option value="">Hour</option>
        {Array.from({ length: 12 }, (_, i) => i + 1).map((h) => <option key={h} value={h}>{h}</option>)}
      </select>
      <select className={`input ${error ? 'input-error' : ''}`} value={minute} onChange={(e) => update(hour12, e.target.value, period)} aria-label="Minute">
        <option value="">Min</option>
        {minuteOptions.map((m) => <option key={m} value={m}>{m}</option>)}
      </select>
      <select className={`input ${error ? 'input-error' : ''}`} value={period} onChange={(e) => update(hour12, minute, e.target.value)} aria-label="AM or PM">
        <option value="AM">AM</option>
        <option value="PM">PM</option>
      </select>
    </div>
  );
}

function EntryForm({ entry, labs, onClose, onSaved }) {
  const toast = useToast();
  const { config } = useAuth();
  const editing = !!entry;
  const [f, setF] = useState(editing ? { ...BLANK, ...Object.fromEntries(Object.entries(entry).map(([k, v]) => [k, v ?? ''])) } : BLANK);
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k, v) => { setF((s) => ({ ...s, [k]: v })); setErrors((e) => ({ ...e, [k]: undefined })); setServerError(''); };

  const validate = () => {
    const e = {};
    if (!f.department) e.department = 'Select a department.';
    if (!f.section) e.section = 'Select a section.';
    if (!f.lab_id) e.lab_id = 'Select a laboratory.';
    if (!f.day_of_week) e.day_of_week = 'Select a day.';
    if (!f.start_time) e.start_time = 'Enter the start time.';
    if (!f.end_time) e.end_time = 'Enter the end time.';
    else if (f.start_time && f.end_time <= f.start_time) e.end_time = 'End time must be after the start time.';
    else if (f.start_time && (f.start_time < config.open_time || f.end_time > config.close_time)) e.end_time = `Lab hours are ${fmtTime(config.open_time)} - ${fmtTime(config.close_time)}.`;
    setErrors(e);
    return !Object.keys(e).length;
  };

  // `another` keeps the form open (with the lab/day/department filled in) for quick entry of the whole week
  const submit = async (ev, another = false) => {
    ev.preventDefault();
    if (!validate()) return;
    setBusy(true);
    try {
      const body = { ...f, lab_id: Number(f.lab_id) };
      const r = editing ? await api(`/timetable/${entry.id}`, { method: 'PUT', body }) : await api('/timetable', { method: 'POST', body });
      toast.success(r.message);
      if (r.affected_bookings?.length) {
        toast.error(`${r.affected_bookings.length} existing booking(s) overlap this class. They were kept, but cannot be approved until rescheduled.`);
      }
      if (another) { setF((s) => ({ ...s, start_time: '', end_time: '', subject: '' })); onSaved(false); } else onSaved(true);
    } catch (ex) { setServerError(ex.message); }
    setBusy(false);
  };

  return (
    <Modal open onClose={onClose} size="md" title={editing ? 'Edit timetable entry' : 'Add timetable entry'} subtitle="This lab will show as occupied every week at this time."
      footer={(
        <>
          <button className="btn btn-secondary" onClick={onClose} disabled={busy}>Cancel</button>
          {!editing && <button className="btn btn-secondary" disabled={busy} onClick={(e) => submit(e, true)}>Save &amp; add another</button>}
          <button className="btn btn-primary" form="tt-form" disabled={busy}>{busy && <Spinner />}{editing ? 'Save changes' : 'Save timetable entry'}</button>
        </>
      )}>
      <form id="tt-form" onSubmit={submit} noValidate className="grid gap-4 sm:grid-cols-2">
        {serverError && <Alert tone="error" className="sm:col-span-2">{serverError}</Alert>}
        <Field label="Department" required error={errors.department}>
          <select className={`input ${errors.department ? 'input-error' : ''}`} value={f.department} onChange={(e) => set('department', e.target.value)}>
            <option value="">Select department</option>
            {config.departments.map((d) => <option key={d} value={d}>{d}</option>)}
          </select>
        </Field>
        <Field label="Section" required error={errors.section}>
          <select className={`input ${errors.section ? 'input-error' : ''}`} value={f.section} onChange={(e) => set('section', e.target.value)}>
            <option value="">Select section</option>
            {config.sections.map((x) => <option key={x} value={x}>Section {x}</option>)}
          </select>
        </Field>
        <Field label="Laboratory" required error={errors.lab_id} className="sm:col-span-2">
          <select className={`input ${errors.lab_id ? 'input-error' : ''}`} value={f.lab_id} onChange={(e) => set('lab_id', e.target.value)}>
            <option value="">Select laboratory</option>
            {labs.map((l) => <option key={l.id} value={l.id}>{l.name} - {l.block}</option>)}
          </select>
        </Field>
        <Field label="Day" required error={errors.day_of_week} className="sm:col-span-2">
          <select className={`input ${errors.day_of_week ? 'input-error' : ''}`} value={f.day_of_week} onChange={(e) => set('day_of_week', e.target.value)}>
            <option value="">Select day</option>
            {config.days.map((d) => <option key={d} value={d}>{d}</option>)}
          </select>
        </Field>
        <Field label="Start time" required error={errors.start_time}>
          <Time12Input value={f.start_time} onChange={(value) => set('start_time', value)} error={errors.start_time} slotMinutes={config.slot_minutes} />
        </Field>
        <Field label="End time" required error={errors.end_time}>
          <Time12Input value={f.end_time} onChange={(value) => set('end_time', value)} error={errors.end_time} slotMinutes={config.slot_minutes} />
        </Field>
        <Field label="Subject" hint="Optional." className="sm:col-span-2">
          <input className="input" maxLength={120} value={f.subject} onChange={(e) => set('subject', e.target.value)} placeholder="e.g. Data Structures" />
        </Field>
      </form>
    </Modal>
  );
}

export default function Timetable() {
  const { config } = useAuth();
  const toast = useToast();
  const [labId, setLabId] = useState('');
  const [department, setDepartment] = useState('');
  const [day, setDay] = useState('');
  const [form, setForm] = useState(null); // null | 'new' | entry
  const [confirm, setConfirm] = useState(null);
  const [busy, setBusy] = useState(false);
  const labs = useAsync(() => api('/labs'), []);
  const list = useAsync(() => api('/timetable', { params: { lab_id: labId, department, day } }), [labId, department, day]);

  const remove = async () => {
    setBusy(true);
    try { await api(`/timetable/${confirm.id}`, { method: 'DELETE' }); toast.success('Timetable entry deleted.'); list.reload(true); } catch (ex) { toast.error(ex.message); }
    setBusy(false); setConfirm(null);
  };
  const filtersOn = labId || department || day;

  return (
    <>
      <PageHeader icon={CalendarClock} title="Lab timetable" subtitle="Record which department and section occupies each laboratory every week. Occupied slots cannot be booked."
        actions={<button className="btn btn-teal" onClick={() => setForm('new')}><Plus className="h-4 w-4" />Add entry</button>} />
      <Card pad={false}>
        <div className="grid gap-3 border-b border-slate-100 p-4 sm:grid-cols-3 sm:p-5">
          <select className="input" value={labId} onChange={(e) => setLabId(e.target.value)} aria-label="Laboratory">
            <option value="">All laboratories</option>
            {(labs.data?.labs || []).map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
          </select>
          <select className="input" value={department} onChange={(e) => setDepartment(e.target.value)} aria-label="Department">
            <option value="">All departments</option>
            {config.departments.map((d) => <option key={d} value={d}>{d}</option>)}
          </select>
          <select className="input" value={day} onChange={(e) => setDay(e.target.value)} aria-label="Day">
            <option value="">All days</option>
            {config.days.map((d) => <option key={d} value={d}>{d}</option>)}
          </select>
        </div>
        <Async state={list}>
          {({ entries }) => entries.length === 0 ? (
            <EmptyState icon={CalendarClock} title="No timetable entries" hint={filtersOn ? 'Try different filters.' : 'Add the first entry. You only need to enter the timetable once.'}
              action={!filtersOn && <button className="btn btn-teal" onClick={() => setForm('new')}><Plus className="h-4 w-4" />Add entry</button>} />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px]">
                <thead className="bg-slate-50"><tr><th className="th">Laboratory</th><th className="th">Day</th><th className="th">Time</th><th className="th">Department / section</th><th className="th">Subject</th><th className="th text-right">Actions</th></tr></thead>
                <tbody className="divide-y divide-slate-100">
                  {entries.map((e) => (
                    <tr key={e.id}>
                      <td className="td"><p className="font-semibold text-navy-900">{e.lab_name}</p><p className="text-xs text-slate-500">{e.lab_block}</p></td>
                      <td className="td">{e.day_of_week}</td>
                      <td className="td whitespace-nowrap">{fmtRange(e.start_time, e.end_time)}</td>
                      <td className="td"><Badge tone="navy">{e.department} - Section {e.section}</Badge></td>
                      <td className="td text-slate-600">{e.subject || '-'}</td>
                      <td className="td">
                        <div className="flex justify-end gap-1.5">
                          <button className="rounded-lg p-2 text-slate-500 hover:bg-slate-100" title="Edit" aria-label="Edit entry" onClick={() => setForm(e)}><Pencil className="h-4 w-4" /></button>
                          <button className="rounded-lg p-2 text-rose-500 hover:bg-rose-50" title="Delete" aria-label="Delete entry" onClick={() => setConfirm(e)}><Trash2 className="h-4 w-4" /></button>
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
      {form && (
        <EntryForm entry={form === 'new' ? null : form} labs={labs.data?.labs || []} onClose={() => setForm(null)}
          onSaved={(close) => { if (close) setForm(null); list.reload(true); }} />
      )}
      {confirm && (
        <ConfirmDialog open onClose={() => setConfirm(null)} onConfirm={remove} busy={busy} title="Delete this timetable entry?" confirmLabel="Delete entry"
          message={`${confirm.lab_name} will no longer show as occupied by ${confirm.department} Section ${confirm.section} on ${confirm.day_of_week} (${fmtRange(confirm.start_time, confirm.end_time)}).`} />
      )}
    </>
  );
}
