import { useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarCheck, FilePlus2, Search } from 'lucide-react';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useAsync, useDebounced } from '../hooks';
import { Badge, Card, EmptyState, ErrorState, PageHeader, Skeleton } from '../components/ui';
import { SlotLegend, SlotStrip } from '../components/labParts';
import { fmtDate, fmtRange, fmtTime, snapUp, timeOptions, todayStr } from '../lib';

const STATE_BADGE = {
  available: { tone: 'green', label: 'Free slots' },
  full: { tone: 'blue', label: 'Fully booked' },
  maintenance: { tone: 'red', label: 'Under maintenance' },
};

export default function Availability() {
  const { user, config } = useAuth();
  const [date, setDate] = useState(todayStr());
  const [q, setQ] = useState('');
  const [block, setBlock] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [onlyFree, setOnlyFree] = useState(false);
  const dq = useDebounced(q);
  const times = timeOptions(config.open_time, config.close_time, config.slot_minutes);
  const blocks = useAsync(() => api('/labs/blocks'), []);
  const windowOk = from && to && from < to;
  const data = useAsync(
    () => api('/availability', { params: { date, q: dq, block, time_from: windowOk ? from : '', time_to: windowOk ? to : '', available_only: onlyFree ? 1 : '' } }),
    [date, dq, block, from, to, onlyFree]
  );

  return (
    <>
      <PageHeader icon={CalendarCheck} title="Lab availability" subtitle="Check which laboratories are free on a date and time. Updates automatically as bookings are approved or cancelled." />
      <Card className="mb-6" pad={false}>
        <div className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-6 lg:p-5">
          <div className="relative sm:col-span-2">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input className="input pl-10" placeholder="Lab name or block" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search" />
          </div>
          <select className="input" value={block} onChange={(e) => setBlock(e.target.value)} aria-label="Block">
            <option value="">All blocks</option>
            {(blocks.data?.blocks || []).map((b) => <option key={b}>{b}</option>)}
          </select>
          <input type="date" className="input" value={date} min={user.role === 'faculty' ? todayStr() : undefined} onChange={(e) => setDate(e.target.value || todayStr())} aria-label="Date" />
          <select className="input" value={from} onChange={(e) => setFrom(e.target.value)} aria-label="From time">
            <option value="">From (any)</option>
            {times.slice(0, -1).map((t) => <option key={t} value={t}>{fmtTime(t)}</option>)}
          </select>
          <select className="input" value={to} onChange={(e) => setTo(e.target.value)} aria-label="To time">
            <option value="">To (any)</option>
            {times.slice(1).map((t) => <option key={t} value={t}>{fmtTime(t)}</option>)}
          </select>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 px-4 py-3 lg:px-5">
          <label className="flex cursor-pointer items-center gap-2 text-sm font-medium text-slate-600">
            <input type="checkbox" className="h-4 w-4 rounded border-slate-300 text-teal-600 focus:ring-teal-500" checked={onlyFree} onChange={(e) => setOnlyFree(e.target.checked)} />
            Show only labs with free time{windowOk ? ` between ${fmtTime(from)} and ${fmtTime(to)}` : ''}
          </label>
          <SlotLegend items={['available', 'timetable', 'booked', 'pending', 'maintenance']} />
        </div>
        {(from || to) && !windowOk && <p className="border-t border-slate-100 px-5 py-2.5 text-xs font-medium text-orange-600">Pick both a start and an end time (end after start) to filter by time.</p>}
      </Card>

      <p className="mb-3 text-sm font-semibold text-navy-900">{fmtDate(date)}</p>
      {data.loading && !data.data ? (
        <div className="space-y-4">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-36" />)}</div>
      ) : data.error ? <ErrorState error={data.error} onRetry={data.reload} />
        : data.data.labs.length === 0 ? <Card><EmptyState title="No laboratories match" hint="Change the date, time window or filters." /></Card>
          : (
            <div className="space-y-4">
              {data.data.labs.map((l) => {
                const b = STATE_BADGE[l.date_state];
                const firstFree = l.free_ranges[0];
                return (
                  <Card key={l.id} className="overflow-hidden">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <Link to={`/labs/${l.id}`} className="font-display text-base font-semibold text-navy-900 hover:text-teal-700">{l.name}</Link>
                        <p className="text-xs text-slate-500">{l.block} - {l.capacity} seats{l.active_defects > 0 ? ` - ${l.active_defects} active defect(s)` : ''}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <Badge tone={b.tone}>{b.label}</Badge>
                        {user.role === 'faculty' && l.date_state === 'available' && (
                          <Link to={`/book?lab=${l.id}&date=${date}${firstFree ? `&start=${snapUp(firstFree.start, config.slot_minutes)}` : ''}`} className="btn btn-teal btn-sm"><FilePlus2 className="h-4 w-4" />Book</Link>
                        )}
                      </div>
                    </div>
                    <div className="mt-4"><SlotStrip slots={l.slots} /></div>
                    <div className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
                      <div>
                        <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Free</p>
                        <p className="text-slate-600">{l.date_state === 'maintenance' ? 'Not available (maintenance)' : l.free_ranges.length ? l.free_ranges.map((f) => fmtRange(f.start, f.end)).join(', ') : 'No free time'}</p>
                      </div>
                      <div>
                        <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Occupied</p>
                        <p className="text-slate-600">
                          {[
                            ...l.timetable.map((x) => `${fmtRange(x.start_time, x.end_time)} (${x.department} ${x.section} - regular class)`),
                            ...l.bookings.map((x) => `${fmtRange(x.start_time, x.end_time)}${x.status === 'pending' ? ' (pending)' : ''}`),
                          ].join(', ') || 'Nothing booked'}
                        </p>
                      </div>
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
    </>
  );
}
