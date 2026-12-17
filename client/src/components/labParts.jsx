import { Link } from 'react-router-dom';
import { AlertTriangle, MapPin, Users, Wrench } from 'lucide-react';
import { LabStatusBadge } from './ui';
import { SLOT_STYLE, fmtTime } from '../lib';

/** Compact lab card used in grids (dashboard + laboratory list). */
export function LabCard({ lab, actions }) {
  const s = lab.current_status;
  const strip = { available: 'from-emerald-400 to-teal-400', occupied: 'from-blue-500 to-blue-400', maintenance: 'from-rose-500 to-orange-400' }[s];
  return (
    <article className="card group flex flex-col overflow-hidden transition hover:-translate-y-0.5 hover:shadow-lift">
      <div className={`h-1.5 bg-gradient-to-r ${strip}`} />
      <div className="flex flex-1 flex-col p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <Link to={`/labs/${lab.id}`} className="block truncate font-display text-base font-semibold text-navy-900 hover:text-teal-700">{lab.name}</Link>
            <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-500">
              <MapPin className="h-3.5 w-3.5" />{lab.block}{lab.location ? ` - ${lab.location}` : ''}
            </p>
          </div>
          <LabStatusBadge status={s} />
        </div>
        {lab.description && <p className="mt-3 line-clamp-2 text-sm text-slate-500">{lab.description}</p>}
        <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs font-medium text-slate-500">
          <span className="flex items-center gap-1.5"><Users className="h-3.5 w-3.5 text-slate-400" />{lab.capacity} seats</span>
          <span className="flex items-center gap-1.5"><Wrench className="h-3.5 w-3.5 text-slate-400" />{lab.equipment_count} equipment</span>
          {lab.active_defects > 0 && (
            <span className="flex items-center gap-1.5 text-orange-600"><AlertTriangle className="h-3.5 w-3.5" />{lab.active_defects} active {lab.active_defects === 1 ? 'defect' : 'defects'}</span>
          )}
        </div>
        <div className="mt-auto flex gap-2 pt-5">
          <Link to={`/labs/${lab.id}`} className="btn btn-secondary btn-sm flex-1">View details</Link>
          {actions}
        </div>
      </div>
    </article>
  );
}

/** Row of hourly blocks with the green / blue / orange / red language. */
export function SlotStrip({ slots, compact }) {
  return (
    <div>
      <div className="flex gap-1" role="list" aria-label="Hourly availability">
        {slots.map((s) => {
          const st = SLOT_STYLE[s.state];
          return (
            <div key={s.start} role="listitem" title={`${fmtTime(s.start)} - ${fmtTime(s.end)}: ${st.label}`}
              className={`flex-1 rounded-md border text-center font-semibold ${compact ? 'h-6' : 'h-8 text-[10px] leading-8'}`}
              style={{ background: st.bg, color: st.fg, borderColor: st.border }}>
              {!compact && s.start.slice(0, 2)}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function SlotLegend({ items = ['available', 'timetable', 'booked', 'pending', 'maintenance'], className = '' }) {
  return (
    <div className={`flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs font-medium text-slate-600 ${className}`}>
      {items.map((k) => (
        <span key={k} className="flex items-center gap-1.5">
          <span className="h-3 w-3 rounded" style={{ background: SLOT_STYLE[k].bg, border: `1px solid ${SLOT_STYLE[k].border}` }} />
          {SLOT_STYLE[k].label}
        </span>
      ))}
    </div>
  );
}

/** One warning line used on dashboards and the warnings page. */
export function WarningRow({ w }) {
  const tone = { critical: 'bg-rose-50 text-rose-600', high: 'bg-orange-50 text-orange-600', medium: 'bg-amber-50 text-amber-600', low: 'bg-slate-100 text-slate-500' }[w.severity || w.priority];
  return (
    <li className="flex gap-3 py-3">
      <span className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${tone}`}><AlertTriangle className="h-[18px] w-[18px]" /></span>
      <div className="min-w-0">
        <p className="text-sm font-semibold text-navy-900">{w.equipment_name} - {w.lab_name} <span className="font-normal text-slate-500">({w.block})</span></p>
        <p className="line-clamp-2 text-sm text-slate-500">{w.description}</p>
      </div>
    </li>
  );
}
