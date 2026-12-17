import { useState } from 'react';
import { Mail, Phone, ShieldCheck, User as UserIcon, MapPin, Building } from 'lucide-react';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { Avatar, Badge, Card, Field, PageHeader, Spinner } from '../components/ui';
import { ROLE_LABEL } from '../lib';

export default function Profile() {
  const { user, setUser, config } = useAuth();
  const toast = useToast();
  const [f, setF] = useState({ name: user.name, phone: user.phone || '', department: user.department || '' });
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const set = (k, v) => { setF((s) => ({ ...s, [k]: v })); setErrors((e) => ({ ...e, [k]: undefined })); };

  const submit = async (ev) => {
    ev.preventDefault();
    const e = {};
    if (f.name.trim().length < 2) e.name = 'Enter your full name.';
    if (f.phone && !/^[0-9+\-\s()]{7,20}$/.test(f.phone)) e.phone = 'Enter a valid phone number.';
    setErrors(e);
    if (Object.keys(e).length) return;
    setBusy(true);
    try { const r = await api('/auth/profile', { method: 'PUT', body: f }); setUser(r.user); toast.success('Profile updated.'); } catch (ex) { toast.error(ex.message); }
    setBusy(false);
  };

  return (
    <>
      <PageHeader icon={UserIcon} title="My profile" subtitle="Your account details." />
      <div className="grid gap-6 lg:grid-cols-3">
        <Card>
          <div className="flex flex-col items-center text-center">
            <Avatar name={user.name} size="lg" />
            <h2 className="mt-4 text-lg font-semibold">{user.name}</h2>
            <Badge tone="teal" className="mt-2">{ROLE_LABEL[user.role]}</Badge>
          </div>
          <dl className="mt-6 space-y-3 border-t border-slate-100 pt-5 text-sm">
            <div className="flex items-center gap-3"><Mail className="h-4 w-4 text-slate-400" /><dd className="truncate">{user.email}</dd></div>
            <div className="flex items-center gap-3"><ShieldCheck className="h-4 w-4 text-slate-400" /><dd>{user.user_code ? `${config.id_labels[user.role]}: ${user.user_code}` : `@${user.username}`}</dd></div>
            {user.department && <div className="flex items-center gap-3"><Building className="h-4 w-4 text-slate-400" /><dd>{user.department}</dd></div>}
            {user.block && <div className="flex items-center gap-3"><MapPin className="h-4 w-4 text-slate-400" /><dd>{user.block}</dd></div>}
            {user.phone && <div className="flex items-center gap-3"><Phone className="h-4 w-4 text-slate-400" /><dd>{user.phone}</dd></div>}
          </dl>
        </Card>
        <Card className="lg:col-span-2" title="Edit details" subtitle="Email, ID and role can only be changed by an administrator.">
          <form onSubmit={submit} noValidate className="grid gap-5 sm:grid-cols-2">
            <Field label="Full name" required error={errors.name} className="sm:col-span-2"><input className={`input ${errors.name ? 'input-error' : ''}`} value={f.name} onChange={(e) => set('name', e.target.value)} /></Field>
            <Field label="Department">
              <select className="input" value={f.department} onChange={(e) => set('department', e.target.value)}>
                <option value="">Select department</option>
                {(f.department && !config.departments.includes(f.department) ? [...config.departments, f.department] : config.departments).map((d) => <option key={d} value={d}>{d}</option>)}
              </select>
            </Field>
            <Field label="Phone" error={errors.phone}><input className={`input ${errors.phone ? 'input-error' : ''}`} value={f.phone} onChange={(e) => set('phone', e.target.value)} /></Field>
            <Field label="Email"><input className="input" value={user.email} disabled /></Field>
            <Field label="Role"><input className="input" value={ROLE_LABEL[user.role]} disabled /></Field>
            <div className="flex justify-end sm:col-span-2"><button className="btn btn-primary" disabled={busy}>{busy && <Spinner />}Save changes</button></div>
          </form>
        </Card>
      </div>
    </>
  );
}
