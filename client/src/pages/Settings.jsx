import { useState } from 'react';
import { Eye, EyeOff, Info, KeyRound, LogOut, Settings as SettingsIcon } from 'lucide-react';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { Card, Field, PageHeader, Spinner } from '../components/ui';
import { fmtTime } from '../lib';

export default function Settings() {
  const { config, logout } = useAuth();
  const toast = useToast();
  const [f, setF] = useState({ current_password: '', new_password: '', confirm: '' });
  const [show, setShow] = useState(false);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const set = (k, v) => { setF((s) => ({ ...s, [k]: v })); setErrors((e) => ({ ...e, [k]: undefined })); };

  const submit = async (ev) => {
    ev.preventDefault();
    const e = {};
    if (!f.current_password) e.current_password = 'Enter your current password.';
    if (f.new_password.length < 8) e.new_password = 'At least 8 characters.';
    else if (!/[A-Za-z]/.test(f.new_password) || !/\d/.test(f.new_password)) e.new_password = 'Use letters and numbers.';
    if (f.confirm !== f.new_password) e.confirm = 'Passwords do not match.';
    setErrors(e);
    if (Object.keys(e).length) return;
    setBusy(true);
    try {
      const r = await api('/auth/password', { method: 'PUT', body: { current_password: f.current_password, new_password: f.new_password } });
      toast.success(r.message);
      setF({ current_password: '', new_password: '', confirm: '' });
    } catch (ex) { toast.error(ex.message); }
    setBusy(false);
  };
  const type = show ? 'text' : 'password';

  return (
    <>
      <PageHeader icon={SettingsIcon} title="Settings" subtitle="Security and system information." />
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2" title="Change password" subtitle="Use at least 8 characters with letters and numbers.">
          <form onSubmit={submit} noValidate className="max-w-md space-y-5">
            <Field label="Current password" required error={errors.current_password}><input type={type} autoComplete="current-password" className={`input ${errors.current_password ? 'input-error' : ''}`} value={f.current_password} onChange={(e) => set('current_password', e.target.value)} /></Field>
            <Field label="New password" required error={errors.new_password}><input type={type} autoComplete="new-password" className={`input ${errors.new_password ? 'input-error' : ''}`} value={f.new_password} onChange={(e) => set('new_password', e.target.value)} /></Field>
            <Field label="Confirm new password" required error={errors.confirm}><input type={type} autoComplete="new-password" className={`input ${errors.confirm ? 'input-error' : ''}`} value={f.confirm} onChange={(e) => set('confirm', e.target.value)} /></Field>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setShow(!show)}>{show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}{show ? 'Hide' : 'Show'} passwords</button>
              <button className="btn btn-primary" disabled={busy}>{busy ? <Spinner /> : <KeyRound className="h-4 w-4" />}Update password</button>
            </div>
          </form>
        </Card>
        <div className="space-y-6">
          <Card title="System information">
            <dl className="space-y-3 text-sm">
              <div className="flex justify-between"><dt className="text-slate-500">Lab hours</dt><dd className="font-medium text-navy-900">{fmtTime(config.open_time)} - {fmtTime(config.close_time)}</dd></div>
              <div className="flex justify-between"><dt className="text-slate-500">Booking slot step</dt><dd className="font-medium text-navy-900">{config.slot_minutes} minutes</dd></div>
              <div className="flex justify-between"><dt className="text-slate-500">Short-notice window</dt><dd className="font-medium text-navy-900">{config.short_notice_hours} hours</dd></div>
            </dl>
            <p className="mt-4 flex gap-2 rounded-xl bg-slate-50 p-3 text-xs text-slate-500"><Info className="mt-0.5 h-4 w-4 shrink-0" />Cancellations inside the short-notice window alert other faculty in the same block.</p>
          </Card>
          <Card title="Session"><button className="btn btn-secondary w-full !text-rose-600" onClick={logout}><LogOut className="h-4 w-4" />Sign out</button></Card>
        </div>
      </div>
    </>
  );
}
