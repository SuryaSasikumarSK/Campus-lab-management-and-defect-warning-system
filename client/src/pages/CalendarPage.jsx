import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Calendar, dateFnsLocalizer } from 'react-big-calendar';
import { addDays, endOfMonth, endOfWeek, format, getDay, parse, startOfMonth, startOfWeek } from 'date-fns';
import { enIN } from 'date-fns/locale';
import { CalendarDays } from 'lucide-react';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useAsync } from '../hooks';
import { Card, Loading, PageHeader, Alert } from '../components/ui';
import { SlotLegend } from '../components/labParts';
import { SLOT_STYLE, fmtTime, snapUp } from '../lib';

const localizer = dateFnsLocalizer({ format, parse, startOfWeek: (d) => startOfWeek(d, { weekStartsOn: 1 }), getDay, locales: { 'en-IN': enIN } });
const ymd = (d) => format(d, 'yyyy-MM-dd');
const at = (date, time) => new Date(`${date}T${time}:00`);

export default function CalendarPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const labs = useAsync(() => api('/labs'), []);
  const [labId, setLabId] = useState(params.get('lab') || '');
  const [view, setView] = useState('week');
  const [date, setDate] = useState(new Date());
  const [cal, setCal] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!labId && labs.data?.labs.length) setLabId(String(labs.data.labs[0].id));
  }, [labs.data, labId]);

  const range = useMemo(() => {
    if (view === 'month') return [startOfWeek(startOfMonth(date), { weekStartsOn: 1 }), endOfWeek(endOfMonth(date), { weekStartsOn: 1 })];
    if (view === 'week') return [startOfWeek(date, { weekStartsOn: 1 }), addDays(startOfWeek(date, { weekStartsOn: 1 }), 6)];
    return [date, date];
  }, [view, date]);

  const load = useCallback(async () => {
    if (!labId) return;
    setLoading(true); setError('');
    try { setCal(await api('/calendar', { params: { lab_id: labId, from: ymd(range[0]), to: ymd(range[1]) } })); }
    catch (e) { setError(e.message); }
    setLoading(false);
  }, [labId, range]);
  useEffect(() => { load(); }, [load]);

  const events = useMemo(() => (cal?.events || []).map((e) => ({
    ...e,
    start: at(e.date, e.start), end: at(e.date, e.end),
    title: e.type === 'available' ? 'Available' : e.type === 'maintenance' ? 'Under maintenance'
      : e.type === 'timetable' ? `Regular class - ${e.department} ${e.section}${e.subject ? ` (${e.subject})` : ''}`
        : `${e.type === 'pending' ? 'Pending' : 'Booked'}${e.subject ? ` - ${e.subject}` : ''}${e.faculty_name ? ` (${e.faculty_name})` : ''}`,
  })), [cal]);

  const style = (e) => {
    const s = SLOT_STYLE[e.type];
    return { style: { backgroundColor: s.bg, color: s.fg, border: `1px solid ${s.border}` } };
  };
  const onSelect = (e) => {
    if (user.role === 'faculty' && e.type === 'available' && e.start > new Date()) {
      navigate(`/book?lab=${labId}&date=${e.date}&start=${snapUp(format(e.start, 'HH:mm'))}&end=${format(e.end, 'HH:mm')}`);
    }
  };
  const changeLab = (v) => { setLabId(v); setParams({ lab: v }, { replace: true }); };

  return (
    <>
      <PageHeader icon={CalendarDays} title="Availability calendar" subtitle="Daily, weekly and monthly schedule for each laboratory."
        actions={(
          <select className="input !w-auto min-w-[14rem]" value={labId} onChange={(e) => changeLab(e.target.value)} aria-label="Laboratory">
            {(labs.data?.labs || []).map((l) => <option key={l.id} value={l.id}>{l.name} ({l.block})</option>)}
          </select>
        )} />
      <Card>
        <SlotLegend className="mb-4" />
        {user.role === 'faculty' && <Alert tone="info" className="mb-4">Click a green slot to start a booking for that time.</Alert>}
        {error && <Alert tone="error" className="mb-4">{error}</Alert>}
        <div className="relative">
          {(loading || labs.loading) && <div className="absolute inset-0 z-10 flex items-center justify-center rounded-xl bg-white/60"><Loading label="Loading schedule..." /></div>}
          <div className="h-[680px]">
            <Calendar
              localizer={localizer} events={events} view={view} onView={setView} date={date} onNavigate={setDate}
              views={['month', 'week', 'day']} step={30} timeslots={2} culture="en-IN"
              min={at('2000-01-01', cal?.open_time || '08:00')} max={at('2000-01-01', cal?.close_time || '18:00')}
              eventPropGetter={style} onSelectEvent={onSelect} popup
              tooltipAccessor={(e) => `${e.title}: ${fmtTime(format(e.start, 'HH:mm'))} - ${fmtTime(format(e.end, 'HH:mm'))}`}
            />
          </div>
        </div>
      </Card>
    </>
  );
}
