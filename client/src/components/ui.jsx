import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, Inbox, Info, Loader2, RefreshCcw, X, XCircle } from 'lucide-react';
import {
  BOOKING_STATUS, DEFECT_STATUS, EQUIPMENT_STATUS, LAB_STATUS, PRIORITY, TONES,
} from '../lib';

/* ------------------------------ layout bits ------------------------------ */
export function PageHeader({ title, subtitle, actions, icon: Icon }) {
  return (
    <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div className="flex items-start gap-3">
        {Icon && (
          <span className="mt-0.5 hidden h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-navy-800 text-teal-300 shadow-soft sm:flex">
            <Icon className="h-5 w-5" />
          </span>
        )}
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
          {subtitle && <p className="mt-1 max-w-2xl text-sm text-slate-500">{subtitle}</p>}
        </div>
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Card({ title, subtitle, action, children, className = '', pad = true }) {
  return (
    <section className={`card ${className}`}>
      {(title || action) && (
        <header className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-4 sm:px-6">
          <div>
            <h2 className="text-base font-semibold">{title}</h2>
            {subtitle && <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>}
          </div>
          {action}
        </header>
      )}
      <div className={pad ? 'card-pad' : ''}>{children}</div>
    </section>
  );
}

const STAT_TONES = {
  navy: 'bg-navy-50 text-navy-700',
  teal: 'bg-teal-50 text-teal-700',
  green: 'bg-emerald-50 text-emerald-600',
  blue: 'bg-blue-50 text-blue-600',
  orange: 'bg-orange-50 text-orange-600',
  red: 'bg-rose-50 text-rose-600',
};

export function StatCard({ icon: Icon, label, value, tone = 'navy', hint, to }) {
  const body = (
    <div className={`card group flex items-center gap-4 p-4 transition sm:p-5 ${to ? 'hover:-translate-y-0.5 hover:shadow-lift' : ''}`}>
      <span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl ${STAT_TONES[tone]}`}>
        <Icon className="h-6 w-6" />
      </span>
      <div className="min-w-0">
        <p className="truncate text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</p>
        <p className="font-display text-2xl font-semibold leading-tight text-navy-900">{value ?? '-'}</p>
        {hint && <p className="truncate text-xs text-slate-500">{hint}</p>}
      </div>
    </div>
  );
  return to ? <Link to={to} className="block rounded-2xl">{body}</Link> : body;
}

/* ------------------------------ badges ------------------------------ */
export function Badge({ tone = 'slate', children, dot, className = '' }) {
  return (
    <span className={`chip ${TONES[tone]} ${className}`}>
      {dot && <span className={`h-1.5 w-1.5 rounded-full ${dot}`} />}
      {children}
    </span>
  );
}

export const LabStatusBadge = ({ status }) => {
  const s = LAB_STATUS[status] || LAB_STATUS.available;
  return <Badge tone={s.tone} dot={s.dot}>{s.label}</Badge>;
};
export const BookingBadge = ({ status }) => {
  const s = BOOKING_STATUS[status];
  return <Badge tone={s.tone}>{s.label}</Badge>;
};
export const DefectBadge = ({ status }) => {
  const s = DEFECT_STATUS[status];
  return <Badge tone={s.tone}>{s.label}</Badge>;
};
export const PriorityBadge = ({ priority }) => {
  const s = PRIORITY[priority];
  return <Badge tone={s.tone}>{s.label}</Badge>;
};
export const EquipmentBadge = ({ status }) => {
  const s = EQUIPMENT_STATUS[status];
  return <Badge tone={s.tone}>{s.label}</Badge>;
};

/* ------------------------------ states ------------------------------ */
export function Loading({ label = 'Loading...', className = '' }) {
  return (
    <div className={`flex flex-col items-center justify-center gap-3 py-16 text-slate-400 ${className}`} role="status">
      <Loader2 className="h-7 w-7 animate-spin text-teal-500" />
      <span className="text-sm">{label}</span>
    </div>
  );
}

export function Skeleton({ className = '' }) {
  return <div className={`animate-pulse rounded-xl bg-slate-200/70 ${className}`} />;
}

export function EmptyState({ icon: Icon = Inbox, title, hint, action }) {
  return (
    <div className="flex flex-col items-center justify-center px-4 py-14 text-center">
      <span className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
        <Icon className="h-7 w-7" />
      </span>
      <p className="font-display text-base font-semibold text-navy-900">{title}</p>
      {hint && <p className="mt-1 max-w-sm text-sm text-slate-500">{hint}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ErrorState({ error, onRetry }) {
  return (
    <div className="flex flex-col items-center justify-center px-4 py-14 text-center">
      <span className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-50 text-rose-500">
        <AlertTriangle className="h-7 w-7" />
      </span>
      <p className="font-display text-base font-semibold text-navy-900">Something went wrong</p>
      <p className="mt-1 max-w-sm text-sm text-slate-500">{error?.message || 'Please try again.'}</p>
      {onRetry && <button className="btn btn-secondary mt-4" onClick={() => onRetry()}><RefreshCcw className="h-4 w-4" />Try again</button>}
    </div>
  );
}

/** Renders loading / error / data for a useAsync result. */
export function Async({ state, children, skeleton }) {
  if (state.loading && !state.data) return skeleton || <Loading />;
  if (state.error && !state.data) return <ErrorState error={state.error} onRetry={state.reload} />;
  return children(state.data);
}

const ALERT = {
  info: { cls: 'border-blue-200 bg-blue-50 text-blue-900', icon: Info, ic: 'text-blue-500' },
  success: { cls: 'border-emerald-200 bg-emerald-50 text-emerald-900', icon: CheckCircle2, ic: 'text-emerald-500' },
  warning: { cls: 'border-orange-200 bg-orange-50 text-orange-900', icon: AlertTriangle, ic: 'text-orange-500' },
  error: { cls: 'border-rose-200 bg-rose-50 text-rose-900', icon: XCircle, ic: 'text-rose-500' },
};
export function Alert({ tone = 'info', title, children, className = '' }) {
  const a = ALERT[tone];
  const Icon = a.icon;
  return (
    <div className={`flex gap-3 rounded-xl border p-3.5 text-sm ${a.cls} ${className}`} role={tone === 'error' ? 'alert' : undefined}>
      <Icon className={`mt-0.5 h-5 w-5 shrink-0 ${a.ic}`} />
      <div className="min-w-0 flex-1">
        {title && <p className="font-semibold">{title}</p>}
        <div className={title ? 'mt-0.5 opacity-90' : ''}>{children}</div>
      </div>
    </div>
  );
}

/* ------------------------------ forms ------------------------------ */
export function Field({ label, error, hint, required, children, className = '' }) {
  return (
    <div className={className}>
      {label && (
        <label className="label">
          {label}{required && <span className="text-rose-500"> *</span>}
        </label>
      )}
      {children}
      {error ? <p className="mt-1.5 text-xs font-medium text-rose-600">{error}</p> : hint ? <p className="mt-1.5 text-xs text-slate-500">{hint}</p> : null}
    </div>
  );
}

export function Segmented({ value, onChange, options, className = '' }) {
  return (
    <div className={`inline-flex max-w-full overflow-x-auto rounded-xl bg-slate-100 p-1 scroll-thin ${className}`} role="tablist">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="tab"
          aria-selected={value === o.value}
          onClick={() => onChange(o.value)}
          className={`flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-3.5 py-1.5 text-sm font-semibold transition ${
            value === o.value ? 'bg-white text-navy-900 shadow-sm' : 'text-slate-500 hover:text-navy-800'
          }`}
        >
          {o.label}
          {o.count != null && (
            <span className={`rounded-full px-1.5 text-[11px] ${value === o.value ? 'bg-navy-800 text-white' : 'bg-slate-200 text-slate-600'}`}>{o.count}</span>
          )}
        </button>
      ))}
    </div>
  );
}

/* ------------------------------ modal ------------------------------ */
export function Modal({ open, onClose, title, subtitle, children, footer, size = 'md' }) {
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = prev; };
  }, [open, onClose]);

  if (!open) return null;
  const widths = { sm: 'max-w-md', md: 'max-w-xl', lg: 'max-w-3xl' };
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label={title}>
      <div className="absolute inset-0 bg-navy-950/50 backdrop-blur-[2px]" onClick={onClose} />
      <div className={`relative flex max-h-[92vh] w-full ${widths[size]} animate-fade-up flex-col rounded-t-3xl bg-white shadow-lift sm:rounded-3xl`}>
        <header className="flex items-start justify-between gap-4 border-b border-slate-100 px-6 py-4">
          <div>
            <h2 className="text-lg font-semibold">{title}</h2>
            {subtitle && <p className="mt-0.5 text-sm text-slate-500">{subtitle}</p>}
          </div>
          <button onClick={onClose} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600" aria-label="Close"><X className="h-5 w-5" /></button>
        </header>
        <div className="modal-body flex-1 overflow-y-auto px-6 py-5">{children}</div>
        {footer && <footer className="flex flex-wrap justify-end gap-2 border-t border-slate-100 bg-slate-50/60 px-6 py-4 sm:rounded-b-3xl">{footer}</footer>}
      </div>
    </div>
  );
}

export function ConfirmDialog({ open, onClose, onConfirm, title, message, confirmLabel = 'Confirm', tone = 'danger', busy, children }) {
  return (
    <Modal
      open={open} onClose={onClose} title={title} size="sm"
      footer={(
        <>
          <button className="btn btn-secondary" onClick={onClose} disabled={busy}>Keep it</button>
          <button className={`btn ${tone === 'danger' ? 'btn-danger' : 'btn-primary'}`} onClick={onConfirm} disabled={busy}>
            {busy && <Loader2 className="h-4 w-4 animate-spin" />}{confirmLabel}
          </button>
        </>
      )}
    >
      <p className="text-sm text-slate-600">{message}</p>
      {children}
    </Modal>
  );
}

export const Spinner = ({ className = 'h-4 w-4' }) => <Loader2 className={`animate-spin ${className}`} />;

export function Avatar({ name, size = 'md' }) {
  const sizes = { sm: 'h-8 w-8 text-xs', md: 'h-10 w-10 text-sm', lg: 'h-20 w-20 text-2xl' };
  const text = name.replace(/^(Dr|Prof)\.?\s+/i, '').split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0].toUpperCase()).join('');
  return (
    <span className={`inline-flex shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-navy-700 to-navy-900 font-display font-semibold text-teal-200 ${sizes[size]}`}>
      {text}
    </span>
  );
}
