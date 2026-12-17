import { useState } from 'react';
import { Building2, Pencil, Plus, Trash2, Wrench } from 'lucide-react';
import { api } from '../api/client';
import { useToast } from '../context/ToastContext';
import { useAsync } from '../hooks';
import { Async, Badge, Card, ConfirmDialog, EmptyState, EquipmentBadge, Field, LabStatusBadge, Modal, PageHeader, Spinner } from '../components/ui';
import { EQUIPMENT_STATUS } from '../lib';

const BLANK = { name: '', block: '', location: '', capacity: 30, description: '', status: 'available', staff_id: '', status_note: '' };

function LabForm({ lab, staff, onClose, onSaved }) {
  const toast = useToast();
  const editing = !!lab;
  const [f, setF] = useState(editing ? { ...BLANK, ...Object.fromEntries(Object.entries(lab).map(([k, v]) => [k, v ?? ''])), status_note: '' } : BLANK);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const set = (k, v) => { setF((s) => ({ ...s, [k]: v })); setErrors((e) => ({ ...e, [k]: undefined })); };

  const submit = async (ev) => {
    ev.preventDefault();
    const e = {};
    if (f.name.trim().length < 2) e.name = 'Enter the laboratory name.';
    if (!f.block.trim()) e.block = 'Enter the block (e.g. Block A).';
    const cap = Number(f.capacity);
    if (!Number.isInteger(cap) || cap < 1 || cap > 500) e.capacity = 'Whole number between 1 and 500.';
    setErrors(e);
    if (Object.keys(e).length) return;
    setBusy(true);
    try {
      const body = { ...f, capacity: cap, staff_id: f.staff_id || null };
      if (editing) await api(`/labs/${lab.id}`, { method: 'PUT', body }); else await api('/labs', { method: 'POST', body });
      toast.success(editing ? 'Laboratory updated.' : 'Laboratory added.');
      onSaved();
    } catch (ex) { toast.error(ex.message); }
    setBusy(false);
  };

  return (
    <Modal open onClose={onClose} title={editing ? 'Edit laboratory' : 'Add laboratory'}
      footer={(<><button className="btn btn-secondary" onClick={onClose} disabled={busy}>Cancel</button><button className="btn btn-primary" form="lab-form" disabled={busy}>{busy && <Spinner />}{editing ? 'Save changes' : 'Add laboratory'}</button></>)}>
      <form id="lab-form" onSubmit={submit} noValidate className="grid gap-4 sm:grid-cols-2">
        <Field label="Laboratory name" required error={errors.name}><input className={`input ${errors.name ? 'input-error' : ''}`} value={f.name} onChange={(e) => set('name', e.target.value)} /></Field>
        <Field label="Block" required error={errors.block}><input className={`input ${errors.block ? 'input-error' : ''}`} value={f.block} onChange={(e) => set('block', e.target.value)} placeholder="Block A" /></Field>
        <Field label="Location"><input className="input" value={f.location} onChange={(e) => set('location', e.target.value)} placeholder="e.g. Ground floor" /></Field>
        <Field label="Capacity (seats)" required error={errors.capacity}><input type="number" min="1" max="500" className={`input ${errors.capacity ? 'input-error' : ''}`} value={f.capacity} onChange={(e) => set('capacity', e.target.value)} /></Field>
        <Field label="Status">
          <select className="input" value={f.status} onChange={(e) => set('status', e.target.value)}><option value="available">Available</option><option value="maintenance">Under maintenance</option></select>
        </Field>
        <Field label="Lab staff in-charge">
          <select className="input" value={f.staff_id} onChange={(e) => set('staff_id', e.target.value)}><option value="">Unassigned</option>{staff.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
        </Field>
        {(!editing || f.status !== lab.status) && f.status === 'maintenance' && (
          <Field label="Maintenance note" className="sm:col-span-2"><input className="input" value={f.status_note} onChange={(e) => set('status_note', e.target.value)} placeholder="Why is it going into maintenance?" /></Field>
        )}
        <Field label="Description" className="sm:col-span-2"><textarea rows={3} className="input" value={f.description} onChange={(e) => set('description', e.target.value)} /></Field>
      </form>
    </Modal>
  );
}

function EquipmentModal({ labId, onClose, onChanged }) {
  const toast = useToast();
  const state = useAsync(() => api(`/labs/${labId}`), [labId]);
  const [f, setF] = useState({ name: '', equipment_code: '', category: '', status: 'working' });
  const [editId, setEditId] = useState(null);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const set = (k, v) => { setF((s) => ({ ...s, [k]: v })); setErrors((e) => ({ ...e, [k]: undefined })); };
  const reset = () => { setF({ name: '', equipment_code: '', category: '', status: 'working' }); setEditId(null); setErrors({}); };

  const save = async (ev) => {
    ev.preventDefault();
    const e = {};
    if (f.name.trim().length < 2) e.name = 'Enter the equipment name.';
    if (!/^[a-zA-Z0-9._-]{2,50}$/.test(f.equipment_code.trim())) e.equipment_code = 'Letters, numbers, - _ . (2-50).';
    setErrors(e);
    if (Object.keys(e).length) return;
    setBusy(true);
    try {
      if (editId) await api(`/labs/equipment/${editId}`, { method: 'PUT', body: f }); else await api(`/labs/${labId}/equipment`, { method: 'POST', body: f });
      toast.success(editId ? 'Equipment updated.' : 'Equipment added.');
      reset(); await state.reload(true); onChanged();
    } catch (ex) { toast.error(ex.message); }
    setBusy(false);
  };
  const remove = async (id) => {
    try { await api(`/labs/equipment/${id}`, { method: 'DELETE' }); toast.success('Equipment removed.'); await state.reload(true); onChanged(); } catch (ex) { toast.error(ex.message); }
  };

  return (
    <Modal open onClose={onClose} size="lg" title={state.data ? `Equipment - ${state.data.lab.name}` : 'Equipment'} subtitle="Add and maintain the equipment list for this laboratory.">
      <form onSubmit={save} noValidate className="mb-6 grid gap-3 rounded-2xl border border-slate-200 bg-slate-50/60 p-4 sm:grid-cols-2 lg:grid-cols-5">
        <Field label="Name" error={errors.name}><input className={`input ${errors.name ? 'input-error' : ''}`} value={f.name} onChange={(e) => set('name', e.target.value)} placeholder="Projector" /></Field>
        <Field label="Equipment ID" error={errors.equipment_code}><input className={`input ${errors.equipment_code ? 'input-error' : ''}`} value={f.equipment_code} onChange={(e) => set('equipment_code', e.target.value)} placeholder="PRJ-01" /></Field>
        <Field label="Category"><input className="input" value={f.category} onChange={(e) => set('category', e.target.value)} placeholder="Display" /></Field>
        <Field label="Status"><select className="input" value={f.status} onChange={(e) => set('status', e.target.value)}>{Object.entries(EQUIPMENT_STATUS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select></Field>
        <div className="flex items-end gap-2">
          <button className="btn btn-primary flex-1" disabled={busy}>{busy ? <Spinner /> : editId ? 'Update' : <><Plus className="h-4 w-4" />Add</>}</button>
          {editId && <button type="button" className="btn btn-secondary" onClick={reset}>Cancel</button>}
        </div>
      </form>
      <Async state={state}>
        {({ equipment }) => equipment.length === 0 ? <EmptyState icon={Wrench} title="No equipment yet" hint="Add the first item above." /> : (
          <div className="overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full min-w-[520px]">
              <thead className="bg-slate-50"><tr><th className="th">Name</th><th className="th">ID</th><th className="th">Category</th><th className="th">Status</th><th className="th" /></tr></thead>
              <tbody className="divide-y divide-slate-100">
                {equipment.map((e) => (
                  <tr key={e.id}>
                    <td className="td font-medium text-navy-900">{e.name}</td><td className="td font-mono text-xs">{e.equipment_code}</td><td className="td text-slate-500">{e.category || '-'}</td>
                    <td className="td"><EquipmentBadge status={e.status} /></td>
                    <td className="td"><div className="flex justify-end gap-1">
                      <button className="rounded-lg p-2 text-slate-500 hover:bg-slate-100" aria-label={`Edit ${e.name}`} onClick={() => { setEditId(e.id); setF({ name: e.name, equipment_code: e.equipment_code, category: e.category || '', status: e.status }); }}><Pencil className="h-4 w-4" /></button>
                      <button className="rounded-lg p-2 text-rose-500 hover:bg-rose-50" aria-label={`Remove ${e.name}`} onClick={() => remove(e.id)}><Trash2 className="h-4 w-4" /></button>
                    </div></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Async>
    </Modal>
  );
}

export default function LabManagement() {
  const toast = useToast();
  const list = useAsync(() => api('/labs'), []);
  const staff = useAsync(() => api('/users', { params: { role: 'lab_staff', status: 'active' } }), []);
  const [form, setForm] = useState(null);
  const [equip, setEquip] = useState(null);
  const [del, setDel] = useState(null);
  const [busy, setBusy] = useState(false);

  const remove = async () => {
    setBusy(true);
    try { await api(`/labs/${del.id}`, { method: 'DELETE' }); toast.success(`${del.name} deleted.`); list.reload(true); } catch (ex) { toast.error(ex.message); }
    setBusy(false); setDel(null);
  };

  return (
    <>
      <PageHeader icon={Building2} title="Laboratory management" subtitle="Add laboratories, assign blocks and staff, manage equipment and change status."
        actions={<button className="btn btn-teal" onClick={() => setForm('new')}><Plus className="h-4 w-4" />Add laboratory</button>} />
      <Card pad={false}>
        <Async state={list}>
          {({ labs }) => labs.length === 0 ? <EmptyState icon={Building2} title="No laboratories yet" hint="Add your first laboratory." /> : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[820px]">
                <thead className="bg-slate-50"><tr><th className="th">Laboratory</th><th className="th">Block</th><th className="th">Capacity</th><th className="th">In-charge</th><th className="th">Equipment</th><th className="th">Status</th><th className="th text-right">Actions</th></tr></thead>
                <tbody className="divide-y divide-slate-100">
                  {labs.map((l) => (
                    <tr key={l.id} className="hover:bg-slate-50/60">
                      <td className="td"><p className="font-semibold text-navy-900">{l.name}</p><p className="text-xs text-slate-500">{l.location || '-'}</p></td>
                      <td className="td">{l.block}</td>
                      <td className="td">{l.capacity}</td>
                      <td className="td text-slate-600">{l.staff_name || <span className="text-slate-400">Unassigned</span>}</td>
                      <td className="td"><button className="inline-flex items-center gap-1.5 font-semibold text-teal-700 hover:underline" onClick={() => setEquip(l.id)}><Wrench className="h-3.5 w-3.5" />{l.equipment_count} items{l.active_defects ? <Badge tone="orange">{l.active_defects} defect{l.active_defects > 1 ? 's' : ''}</Badge> : null}</button></td>
                      <td className="td"><LabStatusBadge status={l.current_status} /></td>
                      <td className="td"><div className="flex justify-end gap-1.5">
                        <button className="rounded-lg p-2 text-slate-500 hover:bg-slate-100" aria-label={`Edit ${l.name}`} onClick={() => setForm(l)}><Pencil className="h-4 w-4" /></button>
                        <button className="rounded-lg p-2 text-rose-500 hover:bg-rose-50" aria-label={`Delete ${l.name}`} onClick={() => setDel(l)}><Trash2 className="h-4 w-4" /></button>
                      </div></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Async>
      </Card>
      {form && <LabForm lab={form === 'new' ? null : form} staff={staff.data?.users || []} onClose={() => setForm(null)} onSaved={() => { setForm(null); list.reload(true); }} />}
      {equip && <EquipmentModal labId={equip} onClose={() => setEquip(null)} onChanged={() => list.reload(true)} />}
      {del && <ConfirmDialog open onClose={() => setDel(null)} onConfirm={remove} busy={busy} title="Delete this laboratory?" confirmLabel="Delete laboratory" message={`${del.name} and its equipment will be removed. Labs with upcoming bookings cannot be deleted - mark them as under maintenance instead.`} />}
    </>
  );
}
