import { useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, Bug, CheckCircle2, Hammer, Search, Wrench } from 'lucide-react';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useAsync, useDebounced } from '../hooks';
import { Async, Card, DefectBadge, EmptyState, Field, Modal, PageHeader, PriorityBadge, Segmented, Spinner, StatCard } from '../components/ui';
import { CATEGORIES, DEFECT_STATUS, fmtDateShort, fmtStamp } from '../lib';

function DefectModal({ id, onClose, onChanged }) {
  const toast = useToast();
  const state = useAsync(() => api(`/defects/${id}`), [id]);
  const [status, setStatus] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  const save = async (d) => {
    if ((!status || status === d.status) && !note.trim()) { toast.error('Choose a new status or write a maintenance note.'); return; }
    setBusy(true);
    try {
      await api(`/defects/${id}`, { method: 'PATCH', body: { status: status && status !== d.status ? status : undefined, note } });
      toast.success('Defect updated.');
      setNote(''); setStatus('');
      await state.reload(true);
      onChanged();
    } catch (ex) { toast.error(ex.message); }
    setBusy(false);
  };

  return (
    <Modal open onClose={onClose} size="lg" title={state.data ? `${state.data.defect.equipment_name} - ${state.data.defect.lab_name}` : 'Defect'}
      subtitle={state.data ? `${state.data.defect.lab_block}${state.data.defect.equipment_code ? ` - ${state.data.defect.equipment_code}` : ''}` : ''}>
      <Async state={state}>
        {({ defect: d, history }) => (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center gap-2"><DefectBadge status={d.status} /><PriorityBadge priority={d.priority} /><span className="chip bg-slate-100 text-slate-600">{CATEGORIES[d.category]}</span></div>
            <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-700">{d.description}</p>
            <p className="text-xs text-slate-500">Reported by {d.reported_by_name} on {fmtDateShort(d.reported_date)}{d.resolved_at ? ` - resolved ${fmtStamp(d.resolved_at)}` : ''}</p>
            {d.image_path && <a href={d.image_path} target="_blank" rel="noreferrer"><img src={d.image_path} alt="Defect" className="max-h-56 rounded-xl border border-slate-200 object-cover" /></a>}

            <div className="rounded-2xl border border-slate-200 p-4">
              <h3 className="mb-3 text-sm font-semibold">Update this defect</h3>
              <div className="grid gap-4 sm:grid-cols-3">
                <Field label="Status">
                  <select className="input" value={status || d.status} onChange={(e) => setStatus(e.target.value)}>
                    {Object.entries(DEFECT_STATUS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
                  </select>
                </Field>
                <Field label="Maintenance note" className="sm:col-span-2">
                  <input className="input" maxLength={2000} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Replaced the lamp, testing tomorrow" />
                </Field>
              </div>
              <div className="mt-4 flex justify-end"><button className="btn btn-primary btn-sm" disabled={busy} onClick={() => save(d)}>{busy && <Spinner />}Save update</button></div>
            </div>

            <div>
              <h3 className="mb-3 text-sm font-semibold">Defect history</h3>
              {history.length === 0 ? <p className="text-sm text-slate-500">No history yet.</p> : (
                <ol className="relative space-y-4 border-l border-slate-200 pl-5">
                  {history.map((h) => (
                    <li key={h.id} className="relative">
                      <span className="absolute -left-[26px] top-1 h-3 w-3 rounded-full border-2 border-white bg-teal-500 ring-1 ring-teal-500" />
                      <p className="text-sm font-semibold text-navy-900">{h.title}</p>
                      {h.notes && <p className="text-sm text-slate-600">{h.notes}</p>}
                      <p className="text-xs text-slate-400">{h.performed_by_name || 'System'} - {fmtStamp(h.created_at)}</p>
                    </li>
                  ))}
                </ol>
              )}
            </div>
          </div>
        )}
      </Async>
    </Modal>
  );
}

export default function DefectManagement() {
  const { user } = useAuth();
  const [view, setView] = useState('active');
  const [q, setQ] = useState('');
  const [priority, setPriority] = useState('');
  const [category, setCategory] = useState('');
  const [status, setStatus] = useState('');
  const [openId, setOpenId] = useState(null);
  const dq = useDebounced(q);
  const stats = useAsync(() => api('/defects'), []);
  const list = useAsync(() => api('/defects', { params: { view: view === 'all' ? '' : view, q: dq, priority, category, status } }), [view, dq, priority, category, status]);
  const all = stats.data?.defects || [];
  const count = (fn) => all.filter(fn).length;
  const refresh = () => { list.reload(true); stats.reload(true); };
  const filtersOn = q || priority || category || status;

  return (
    <>
      <PageHeader icon={Wrench} title="Defect management" subtitle={user.role === 'admin' ? 'Review reports, monitor maintenance progress and update statuses.' : 'Update statuses, add maintenance notes and review the history for your labs.'}
        actions={user.role === 'lab_staff' && <Link to="/defects/report" className="btn btn-teal"><Bug className="h-4 w-4" />Report defect</Link>} />
      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard icon={AlertTriangle} tone="orange" label="Active defects" value={count((d) => d.status !== 'resolved')} />
        <StatCard icon={Bug} tone="red" label="Newly reported" value={count((d) => d.status === 'reported')} />
        <StatCard icon={Hammer} tone="blue" label="Under maintenance" value={count((d) => d.status === 'under_maintenance')} />
        <StatCard icon={CheckCircle2} tone="green" label="Resolved" value={count((d) => d.status === 'resolved')} />
      </div>
      <Card pad={false}>
        <div className="space-y-4 border-b border-slate-100 p-4 sm:p-5">
          <Segmented value={view} onChange={setView} options={[{ value: 'active', label: 'Active' }, { value: 'history', label: 'Resolved / history' }, { value: 'all', label: 'All' }]} />
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input className="input pl-10" placeholder="Search equipment, ID or lab" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search defects" />
            </div>
            <select className="input" value={priority} onChange={(e) => setPriority(e.target.value)} aria-label="Priority"><option value="">Any priority</option>{['critical', 'high', 'medium', 'low'].map((p) => <option key={p} value={p}>{p[0].toUpperCase() + p.slice(1)}</option>)}</select>
            <select className="input" value={category} onChange={(e) => setCategory(e.target.value)} aria-label="Category"><option value="">Any category</option>{Object.entries(CATEGORIES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
            {view === 'all' && <select className="input" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Status"><option value="">Any status</option>{Object.entries(DEFECT_STATUS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select>}
          </div>
        </div>
        <Async state={list}>
          {({ defects }) => defects.length === 0 ? (
            <EmptyState icon={CheckCircle2} title={view === 'active' && !filtersOn ? 'No active defects' : 'No defects found'} hint={filtersOn ? 'Nothing matches your filters.' : 'Everything is working fine.'} />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[820px]">
                <thead className="bg-slate-50"><tr><th className="th">Equipment</th><th className="th">Laboratory</th><th className="th">Issue</th><th className="th">Priority</th><th className="th">Status</th><th className="th">Reported</th><th className="th" /></tr></thead>
                <tbody className="divide-y divide-slate-100">
                  {defects.map((d) => (
                    <tr key={d.id} className={`cursor-pointer hover:bg-slate-50/70 ${d.status !== 'resolved' && ['critical', 'high'].includes(d.priority) ? 'bg-rose-50/30' : ''}`} onClick={() => setOpenId(d.id)}>
                      <td className="td"><p className="font-semibold text-navy-900">{d.equipment_name}</p><p className="font-mono text-xs text-slate-400">{d.equipment_code || '-'}</p></td>
                      <td className="td"><p className="text-navy-900">{d.lab_name}</p><p className="text-xs text-slate-500">{d.lab_block}</p></td>
                      <td className="td max-w-xs"><p className="line-clamp-2 text-slate-600">{d.description}</p><p className="text-xs text-slate-400">{CATEGORIES[d.category]}</p></td>
                      <td className="td"><PriorityBadge priority={d.priority} /></td>
                      <td className="td"><DefectBadge status={d.status} /></td>
                      <td className="td whitespace-nowrap text-slate-500">{fmtDateShort(d.reported_date)}</td>
                      <td className="td text-right"><button className="btn btn-secondary btn-sm" onClick={(e) => { e.stopPropagation(); setOpenId(d.id); }}>Manage</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Async>
      </Card>
      {openId && <DefectModal id={openId} onClose={() => setOpenId(null)} onChanged={refresh} />}
    </>
  );
}
