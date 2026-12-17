import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ArrowRight, CalendarCheck, Eye, EyeOff, IdCard, Loader2, Lock, Mail, ShieldAlert, FlaskConical } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { api } from '../api/client';
import { Alert, Field, Modal, Segmented } from '../components/ui';
import { Brand } from '../components/Logo';

const DEMO = [
  { label: 'Admin / HOD', role: 'admin', id: 'admin', pw: 'Admin@123' },
  { label: 'Faculty', role: 'faculty', id: 'FAC001', pw: 'Faculty@123' },
  { label: 'Lab Staff', role: 'lab_staff', id: 'STF001', pw: 'Staff@123' },
  { label: 'Student', role: 'student', id: '24MCA001', pw: 'Student@123' },
];

/* the ID field changes with the selected user type */
const USER_TYPES = [
  { value: 'student', label: 'Student' },
  { value: 'faculty', label: 'Faculty' },
  { value: 'lab_staff', label: 'Lab Staff' },
  { value: 'admin', label: 'Admin' },
];
const ID_FIELD = {
  student: { label: 'Roll Number', placeholder: 'e.g. 24MCA001', icon: IdCard },
  faculty: { label: 'Faculty ID', placeholder: 'e.g. FAC001', icon: IdCard },
  lab_staff: { label: 'Staff ID', placeholder: 'e.g. STF001', icon: IdCard },
  admin: { label: 'Email or username', placeholder: 'admin@college.edu', icon: Mail },
};

const FEATURES = [
  { icon: CalendarCheck, title: 'Live lab availability', text: 'See free and occupied slots for every laboratory in real time.' },
  { icon: FlaskConical, title: 'Conflict-free booking', text: 'Faculty requests are checked so a lab is never double booked.' },
  { icon: ShieldAlert, title: 'Defect & maintenance alerts', text: 'Know about faulty equipment before you plan your session.' },
];

function ForgotPassword({ open, onClose }) {
  const [identifier, setIdentifier] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const submit = async (e) => {
    e.preventDefault();
    setErr('');
    if (!identifier.trim()) { setErr('Enter your email or ID.'); return; }
    setBusy(true);
    try { setMsg((await api('/auth/forgot-password', { method: 'POST', body: { identifier } })).message); } catch (ex) { setErr(ex.message); }
    setBusy(false);
  };
  const close = () => { setMsg(''); setErr(''); setIdentifier(''); onClose(); };

  return (
    <Modal open={open} onClose={close} title="Forgot your password?" subtitle="We'll alert the administrator, who will set a new password for you." size="sm">
      {msg ? (
        <div className="space-y-4">
          <Alert tone="success">{msg}</Alert>
          <button className="btn btn-primary w-full" onClick={close}>Back to sign in</button>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-4" noValidate>
          {err && <Alert tone="error">{err}</Alert>}
          <Field label="Email or ID" required>
            <input className="input" value={identifier} onChange={(e) => setIdentifier(e.target.value)} placeholder="you@college.edu or your Roll No / ID" autoFocus />
          </Field>
          <button className="btn btn-primary w-full" disabled={busy}>{busy && <Loader2 className="h-4 w-4 animate-spin" />}Send reset request</button>
        </form>
      )}
    </Modal>
  );
}

export default function Login() {
  const { login, config } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [role, setRole] = useState('student');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [busy, setBusy] = useState(false);
  const [forgot, setForgot] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    const next = {};
    if (!identifier.trim()) next.identifier = `Please enter your ${ID_FIELD[role].label}.`;
    if (!password) next.password = 'Please enter your password.';
    setErrors(next);
    setServerError('');
    if (Object.keys(next).length) return;
    setBusy(true);
    try {
      await login(role, identifier.trim(), password);
      navigate(location.state?.from?.pathname && location.state.from.pathname !== '/login' ? location.state.from.pathname : '/dashboard', { replace: true });
    } catch (ex) {
      setServerError(ex.message);
      setBusy(false);
    }
  };

  const idf = ID_FIELD[role];
  const IdIcon = idf.icon;
  const pickRole = (r) => { setRole(r); setIdentifier(''); setErrors({}); setServerError(''); };

  return (
    <div className="grid min-h-screen lg:grid-cols-[1.05fr_1fr]">
      {/* brand panel */}
      <aside className="relative hidden overflow-hidden bg-gradient-to-br from-navy-900 via-navy-900 to-navy-950 p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <div className="pointer-events-none absolute -right-32 -top-32 h-96 w-96 rounded-full bg-teal-400/10 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-40 -left-20 h-[28rem] w-[28rem] rounded-full bg-blue-500/10 blur-3xl" />
        <svg className="pointer-events-none absolute inset-0 h-full w-full opacity-[0.07]" aria-hidden="true">
          <defs><pattern id="grid" width="36" height="36" patternUnits="userSpaceOnUse"><path d="M36 0H0V36" fill="none" stroke="white" strokeWidth="1" /></pattern></defs>
          <rect width="100%" height="100%" fill="url(#grid)" />
        </svg>
        <Brand light />
        <div className="relative max-w-lg">
          <p className="mb-4 inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold tracking-wide text-teal-200 ring-1 ring-white/15">
            <span className="h-1.5 w-1.5 rounded-full bg-teal-300" />College Laboratory Management
          </p>
          <h1 className="font-display text-4xl font-semibold leading-tight !text-white xl:text-[2.6rem]">
            Campus Lab Booking <span className="text-teal-300">&amp; Defect Warning</span> System
          </h1>
          <p className="mt-4 text-base leading-relaxed text-slate-300">
            One place to check laboratory availability, book sessions, and stay informed about equipment problems and maintenance.
          </p>
          <ul className="mt-10 space-y-5">
            {FEATURES.map(({ icon: Icon, title, text }) => (
              <li key={title} className="flex gap-4">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/10 text-teal-300 ring-1 ring-white/10"><Icon className="h-5 w-5" /></span>
                <div><p className="font-semibold text-white">{title}</p><p className="text-sm text-slate-400">{text}</p></div>
              </li>
            ))}
          </ul>
        </div>
        <p className="relative text-xs text-slate-500">Department of Computer Science &middot; College Mini Project</p>
      </aside>

      {/* form */}
      <main className="flex items-center justify-center px-5 py-10 sm:px-10">
        <div className="w-full max-w-md animate-fade-up">
          <div className="mb-8 lg:hidden"><Brand /></div>
          <h2 className="text-3xl font-semibold tracking-tight">Welcome back</h2>
          <p className="mt-2 text-sm text-slate-500">Sign in to your account to continue.</p>

          {serverError && <Alert tone="error" className="mt-6">{serverError}</Alert>}

          <form onSubmit={submit} className="mt-6 space-y-5" noValidate>
            <Field label="Sign in as">
              <Segmented value={role} onChange={pickRole} options={USER_TYPES} className="w-full [&>button]:flex-1 [&>button]:justify-center" />
            </Field>
            <Field label={idf.label} error={errors.identifier}>
              <div className="relative">
                <IdIcon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input className={`input pl-10 ${errors.identifier ? 'input-error' : ''}`} value={identifier} onChange={(e) => setIdentifier(e.target.value)}
                  placeholder={idf.placeholder} autoComplete="username" autoFocus />
              </div>
            </Field>
            <Field label="Password" error={errors.password}>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input className={`input px-10 ${errors.password ? 'input-error' : ''}`} type={show ? 'text' : 'password'} value={password}
                  onChange={(e) => setPassword(e.target.value)} placeholder="Enter your password" autoComplete="current-password" />
                <button type="button" onClick={() => setShow(!show)} className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                  aria-label={show ? 'Hide password' : 'Show password'}>
                  {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </Field>
            <div className="flex justify-end">
              <button type="button" onClick={() => setForgot(true)} className="text-sm font-semibold text-teal-700 hover:underline">Forgot password?</button>
            </div>
            <button className="btn btn-primary w-full !py-3 text-base" disabled={busy}>
              {busy ? <Loader2 className="h-5 w-5 animate-spin" /> : <>Sign in<ArrowRight className="h-4 w-4" /></>}
            </button>
          </form>

          {config.demo_mode && (
            <div className="mt-8 rounded-2xl border border-dashed border-slate-300 bg-white/60 p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Demo accounts - click to fill</p>
              <div className="mt-3 grid grid-cols-2 gap-2">
                {DEMO.map((d) => (
                  <button key={d.role} type="button" onClick={() => { setRole(d.role); setIdentifier(d.id); setPassword(d.pw); setErrors({}); setServerError(''); }}
                    className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-left text-sm transition hover:border-teal-400 hover:bg-teal-50/50">
                    <span className="block font-semibold text-navy-800">{d.label}</span>
                    <span className="block text-xs text-slate-500">{d.id}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </main>
      <ForgotPassword open={forgot} onClose={() => setForgot(false)} />
    </div>
  );
}
