import { format } from 'date-fns';

/* ---------- date / time helpers (server sends "YYYY-MM-DD" and "HH:MM") ---------- */
const parseDate = (s) => new Date(`${String(s).slice(0, 10)}T00:00:00`);
export const todayStr = () => format(new Date(), 'yyyy-MM-dd');
export const fmtDate = (s) => (s ? format(parseDate(s), 'EEE, d MMM yyyy') : '-');
export const fmtDateShort = (s) => (s ? format(parseDate(s), 'd MMM') : '-');
export const fmtTime = (t) => {
  if (!t) return '';
  const [h, m] = t.split(':').map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
};
export const fmtRange = (a, b) => `${fmtTime(a)} - ${fmtTime(b)}`;
export const parseStamp = (s) => new Date(String(s).replace(' ', 'T'));
export const timeAgo = (s) => {
  const diff = (Date.now() - parseStamp(s).getTime()) / 1000;
  if (diff < 60) return 'just now';
  if (diff < 3600) return `${Math.floor(diff / 60)} min ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)} h ago`;
  if (diff < 86400 * 7) return `${Math.floor(diff / 86400)} d ago`;
  return format(parseStamp(s), 'd MMM yyyy');
};
export const fmtStamp = (s) => (s ? format(parseStamp(s), 'd MMM yyyy, h:mm a') : '-');

export const timeOptions = (open = '08:00', close = '18:00', step = 30) => {
  const toMin = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
  const out = [];
  for (let m = toMin(open); m <= toMin(close); m += step) {
    out.push(`${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`);
  }
  return out;
};

/** Rounds "HH:MM" up to the next booking step (15:05 -> 15:30), because bookings use fixed-length slots. */
export const snapUp = (t, step = 30) => {
  const [h, m] = t.split(':').map(Number);
  const total = Math.ceil((h * 60 + m) / step) * step;
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
};

export const initials = (name = '') =>
  name.replace(/^(Dr|Prof)\.?\s+/i, '').split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0].toUpperCase()).join('');

/* ---------- roles ---------- */
export const ROLE_LABEL = { student: 'Student', faculty: 'Faculty', lab_staff: 'Lab Staff', admin: 'Admin / HOD' };

/* ---------- status vocab (colour language used everywhere) ---------- */
export const TONES = {
  green: 'bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-600/20',
  blue: 'bg-blue-50 text-blue-700 ring-1 ring-inset ring-blue-600/20',
  orange: 'bg-orange-50 text-orange-700 ring-1 ring-inset ring-orange-600/25',
  red: 'bg-rose-50 text-rose-700 ring-1 ring-inset ring-rose-600/20',
  slate: 'bg-slate-100 text-slate-600 ring-1 ring-inset ring-slate-500/15',
  teal: 'bg-teal-50 text-teal-700 ring-1 ring-inset ring-teal-600/20',
  navy: 'bg-navy-50 text-navy-700 ring-1 ring-inset ring-navy-600/15',
  yellow: 'bg-amber-50 text-amber-700 ring-1 ring-inset ring-amber-600/20',
};

export const LAB_STATUS = {
  available: { label: 'Available', tone: 'green', dot: 'bg-emerald-500' },
  occupied: { label: 'In use now', tone: 'blue', dot: 'bg-blue-500' },
  maintenance: { label: 'Under maintenance', tone: 'red', dot: 'bg-rose-500' },
  full: { label: 'Fully booked', tone: 'blue', dot: 'bg-blue-500' },
};
export const BOOKING_STATUS = {
  pending: { label: 'Pending approval', tone: 'orange' },
  approved: { label: 'Approved', tone: 'green' },
  rejected: { label: 'Rejected', tone: 'red' },
  cancelled: { label: 'Cancelled', tone: 'slate' },
};
export const DEFECT_STATUS = {
  reported: { label: 'Reported', tone: 'orange' },
  under_maintenance: { label: 'Under maintenance', tone: 'blue' },
  resolved: { label: 'Resolved', tone: 'green' },
};
export const PRIORITY = {
  low: { label: 'Low', tone: 'slate' },
  medium: { label: 'Medium', tone: 'yellow' },
  high: { label: 'High', tone: 'orange' },
  critical: { label: 'Critical', tone: 'red' },
};
export const CATEGORIES = {
  computer: 'Computer issue',
  projector: 'Projector issue',
  network: 'Internet / network issue',
  electrical: 'Electrical issue',
  hardware: 'Hardware issue',
  other: 'Other',
};
export const EQUIPMENT_STATUS = {
  working: { label: 'Working', tone: 'green' },
  faulty: { label: 'Faulty', tone: 'red' },
  under_maintenance: { label: 'Under maintenance', tone: 'blue' },
};

/* calendar / slot colours: green available, blue booked, red maintenance, orange pending */
export const SLOT_STYLE = {
  available: { bg: '#d1fae5', fg: '#065f46', border: '#34d399', label: 'Available' },
  booked: { bg: '#2563eb', fg: '#ffffff', border: '#1d4ed8', label: 'Booked' },
  pending: { bg: '#fb923c', fg: '#431407', border: '#ea580c', label: 'Pending approval' },
  maintenance: { bg: '#e11d48', fg: '#ffffff', border: '#be123c', label: 'Under maintenance' },
  timetable: { bg: '#6d28d9', fg: '#ffffff', border: '#5b21b6', label: 'Regular class (timetable)' },
  past: { bg: '#f1f5f9', fg: '#94a3b8', border: '#e2e8f0', label: 'Past' },
};
