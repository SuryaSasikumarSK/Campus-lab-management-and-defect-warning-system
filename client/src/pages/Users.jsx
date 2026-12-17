import { useState } from 'react';
import { Pencil, Plus, Search, Trash2, UserCheck, UserX, Users as UsersIcon } from 'lucide-react';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useAsync, useDebounced } from '../hooks';
import { Async, Avatar, Badge, Card, ConfirmDialog, EmptyState, Field, Modal, PageHeader, Spinner } from '../components/ui';
import { ROLE_LABEL } from '../lib';

const ROLE_TONE = { admin: 'navy', faculty: 'teal', lab_staff: 'blue', student: 'slate' };
const BLANK = { name: '', email: '', username: '', user_code: '', role: 'student', department: '', block: '', phone: '', password: '' };

/** A value saved before the dropdowns existed stays selectable so editing an old user never wipes it. */
const withLegacy = (list, value) => (value && !list.includes(value) ? [...list, value] : list);

function UserForm({ user, onClose, onSaved }) {
  const toast = useToast();
  const { config } = useAuth();
  const editing = !!user;
  const [f, setF] = useState(editing ? { ...BLANK, ...Object.fromEntries(Object.entries(user).map(([k, v]) => [k, v ?? ''])), password: '' } : BLANK);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const set = (k, v) => { setF((s) => ({ ...s, [k]: v })); setErrors((e) => ({ ...e, [k]: undefined })); };
  const idLabel = config.id_labels[f.role];

  const validate = () => {
    const e = {};
    if (f.name.trim().length < 2) e.name = 'Enter the full name.';
    if (!/^\S+@\S+\.\S+$/.test(f.email.trim())) e.email = 'Enter a valid email address.';
    const idLabel = config.id_labels[f.role];
    if (idLabel && !/^[a-zA-Z0-9._-]{3,30}$/.test(f.user_code.trim())) e.user_code = `Enter the ${idLabel} (3-30 characters: letters, numbers, . _ -).`;
    if (f.username.trim() ? !/^[a-zA-Z0-9._-]{3,30}$/.test(f.username.trim()) : !idLabel) e.username = '3-30 characters: letters, numbers, . _ -';
    if (f.role !== 'admin' && !f.department) e.department = 'Select a department.';
    if ((f.role === 'faculty' || f.role === 'lab_staff') && !f.block) e.block = 'Select a block.';
    if (!editing || f.password) {
      if (f.password.length < 8) e.password = 'At least 8 characters.';
      else if (!/[A-Za-z]/.test(f.password) || !/\d/.test(f.password)) e.password = 'Use letters and numbers.';
    }
    if (f.phone && !/^[0-9+\-\s()]{7,20}$/.test(f.phone)) e.phone = 'Enter a valid phone number.';
    setErrors(e);
    return !Object.keys(e).length;
  };

  const submit = async (ev) => {
    ev.preventDefault();
    if (!validate()) return;
    setBusy(true);
    try {
      if (editing) await api(`/users/${user.id}`, { method: 'PUT', body: f });
      else await api('/users', { method: 'POST', body: f });
      toast.success(editing ? 'User updated.' : 'User created.');
      onSaved();
    } catch (ex) { toast.error(ex.message); }
    setBusy(false);
  };

  return (
    <Modal open onClose={onClose} size="md" title={editing ? 'Edit user' : 'Add user'}
      footer={(<><button className="btn btn-secondary" onClick={onClose} disabled={busy}>Cancel</button><button className="btn btn-primary" form="user-form" disabled={busy}>{busy && <Spinner />}{editing ? 'Save changes' : 'Create user'}</button></>)}>
      <form id="user-form" onSubmit={submit} noValidate className="grid gap-4 sm:grid-cols-2">
        <Field label="Full name" required error={errors.name} className="sm:col-span-2"><input className={`input ${errors.name ? 'input-error' : ''}`} value={f.name} onChange={(e) => set('name', e.target.value)} /></Field>
        <Field label="Email" required error={errors.email}><input type="email" className={`input ${errors.email ? 'input-error' : ''}`} value={f.email} onChange={(e) => set('email', e.target.value)} /></Field>
        <Field label="Role" required>
          <select className="input" value={f.role} onChange={(e) => set('role', e.target.value)}>{Object.entries(ROLE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
        </Field>
        {idLabel ? (
          <Field label={idLabel} required error={errors.user_code} hint="Used to sign in.">
            <input className={`input ${errors.user_code ? 'input-error' : ''}`} value={f.user_code} onChange={(e) => set('user_code', e.target.value)}
              placeholder={{ student: 'e.g. 24MCA001', faculty: 'e.g. FAC001', lab_staff: 'e.g. STF001' }[f.role]} />
          </Field>
        ) : <div className="hidden sm:block" />}
        <Field label="Username" required={!idLabel} error={errors.username} hint={idLabel ? `Optional - defaults to the ${idLabel}.` : 'Admins sign in with email or username.'}>
          <input className={`input ${errors.username ? 'input-error' : ''}`} value={f.username} onChange={(e) => set('username', e.target.value)} />
        </Field>
        <Field label={editing ? 'New password' : 'Password'} required={!editing} error={errors.password} hint={editing ? 'Leave blank to keep the current password.' : 'Min 8 characters, letters and numbers.'}>
          <input type="password" autoComplete="new-password" className={`input ${errors.password ? 'input-error' : ''}`} value={f.password} onChange={(e) => set('password', e.target.value)} />
        </Field>
        <Field label="Department" required={f.role !== 'admin'} error={errors.department}>
          <select className={`input ${errors.department ? 'input-error' : ''}`} value={f.department} onChange={(e) => set('department', e.target.value)}>
            <option value="">Select department</option>
            {withLegacy(config.departments, f.department).map((d) => <option key={d} value={d}>{d}</option>)}
          </select>
        </Field>
        <Field label="Block" required={f.role === 'faculty' || f.role === 'lab_staff'} error={errors.block} hint="Faculty are alerted about free slots in their block.">
          <select className={`input ${errors.block ? 'input-error' : ''}`} value={f.block} onChange={(e) => set('block', e.target.value)}>
            <option value="">Select block</option>
            {withLegacy(config.blocks, f.block).map((b) => <option key={b} value={b}>{b}</option>)}
          </select>
        </Field>
        <Field label="Phone" error={errors.phone}><input className={`input ${errors.phone ? 'input-error' : ''}`} value={f.phone} onChange={(e) => set('phone', e.target.value)} /></Field>
      </form>
    </Modal>
  );
}

export default function Users() {
  const { user: me, config } = useAuth();
  const toast = useToast();
  const [q, setQ] = useState('');
  const [role, setRole] = useState('');
  const [status, setStatus] = useState('');
  const [form, setForm] = useState(null); // null | 'new' | user
  const [confirm, setConfirm] = useState(null); // { type, user }
  const [busy, setBusy] = useState(false);
  const dq = useDebounced(q);
  const list = useAsync(() => api('/users', { params: { q: dq, role, status } }), [dq, role, status]);

  const act = async () => {
    setBusy(true);
    try {
      if (confirm.type === 'delete') { await api(`/users/${confirm.user.id}`, { method: 'DELETE' }); toast.success('User deleted.'); }
      else {
        const active = confirm.type === 'activate';
        await api(`/users/${confirm.user.id}/active`, { method: 'PATCH', body: { is_active: active } });
        toast.success(active ? 'User activated.' : 'User deactivated.');
      }
      list.reload(true);
    } catch (ex) { toast.error(ex.message); }
    setBusy(false); setConfirm(null);
  };
  const filtersOn = q || role || status;

  return (
    <>
      <PageHeader icon={UsersIcon} title="User management" subtitle="Add users, assign roles and deactivate accounts."
        actions={<button className="btn btn-teal" onClick={() => setForm('new')}><Plus className="h-4 w-4" />Add user</button>} />
      <Card pad={false}>
        <div className="grid gap-3 border-b border-slate-100 p-4 sm:grid-cols-3 sm:p-5">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input className="input pl-10" placeholder="Search name, email, username or ID" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search users" />
          </div>
          <select className="input" value={role} onChange={(e) => setRole(e.target.value)} aria-label="Role"><option value="">All roles</option>{Object.entries(ROLE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
          <select className="input" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Status"><option value="">Active &amp; inactive</option><option value="active">Active</option><option value="inactive">Inactive</option></select>
        </div>
        <Async state={list}>
          {({ users }) => users.length === 0 ? (
            <EmptyState icon={UsersIcon} title="No users found" hint={filtersOn ? 'Try different filters.' : 'Add the first user.'} />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px]">
                <thead className="bg-slate-50"><tr><th className="th">User</th><th className="th">Role</th><th className="th">Department / block</th><th className="th">Status</th><th className="th text-right">Actions</th></tr></thead>
                <tbody className="divide-y divide-slate-100">
                  {users.map((u) => (
                    <tr key={u.id} className={u.is_active ? '' : 'bg-slate-50/70 text-slate-400'}>
                      <td className="td">
                        <div className="flex items-center gap-3"><Avatar name={u.name} size="sm" /><div className="min-w-0"><p className="font-semibold text-navy-900">{u.name}{u.id === me.id && <span className="ml-1.5 text-xs font-normal text-slate-400">(you)</span>}</p><p className="truncate text-xs text-slate-500">{u.user_code ? `${config.id_labels[u.role]}: ${u.user_code} - ` : ''}{u.email}</p></div></div>
                      </td>
                      <td className="td"><Badge tone={ROLE_TONE[u.role]}>{ROLE_LABEL[u.role]}</Badge></td>
                      <td className="td text-slate-600">{[u.department, u.block].filter(Boolean).join(' - ') || '-'}</td>
                      <td className="td"><Badge tone={u.is_active ? 'green' : 'slate'}>{u.is_active ? 'Active' : 'Inactive'}</Badge></td>
                      <td className="td">
                        <div className="flex justify-end gap-1.5">
                          <button className="rounded-lg p-2 text-slate-500 hover:bg-slate-100" title="Edit" aria-label={`Edit ${u.name}`} onClick={() => setForm(u)}><Pencil className="h-4 w-4" /></button>
                          {u.id !== me.id && (
                            <button className="rounded-lg p-2 text-slate-500 hover:bg-slate-100" title={u.is_active ? 'Deactivate' : 'Activate'} aria-label={u.is_active ? `Deactivate ${u.name}` : `Activate ${u.name}`}
                              onClick={() => (u.is_active ? setConfirm({ type: 'deactivate', user: u }) : setConfirm({ type: 'activate', user: u }))}>
                              {u.is_active ? <UserX className="h-4 w-4" /> : <UserCheck className="h-4 w-4 text-emerald-600" />}
                            </button>
                          )}
                          {u.id !== me.id && <button className="rounded-lg p-2 text-rose-500 hover:bg-rose-50" title="Delete" aria-label={`Delete ${u.name}`} onClick={() => setConfirm({ type: 'delete', user: u })}><Trash2 className="h-4 w-4" /></button>}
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
      {form && <UserForm user={form === 'new' ? null : form} onClose={() => setForm(null)} onSaved={() => { setForm(null); list.reload(true); }} />}
      {confirm && (
        <ConfirmDialog open onClose={() => setConfirm(null)} onConfirm={act} busy={busy} tone={confirm.type === 'activate' ? 'primary' : 'danger'}
          title={{ delete: 'Delete this user?', deactivate: 'Deactivate this user?', activate: 'Activate this user?' }[confirm.type]}
          confirmLabel={{ delete: 'Delete user', deactivate: 'Deactivate', activate: 'Activate' }[confirm.type]}
          message={{
            delete: `${confirm.user.name} will be removed permanently. Users with bookings or defect reports can only be deactivated.`,
            deactivate: `${confirm.user.name} will no longer be able to sign in. Their records are kept.`,
            activate: `${confirm.user.name} will be able to sign in again.`,
          }[confirm.type]} />
      )}
    </>
  );
}
