import {
  Bell, CalendarCheck, CalendarX, CheckCircle2, ClipboardList, DoorOpen, KeyRound, ShieldAlert, Wrench, XCircle, Bug, Send,
} from 'lucide-react';

/** Icon + colours for each notification type. */
const META = {
  booking_approved: { icon: CheckCircle2, cls: 'bg-emerald-50 text-emerald-600' },
  booking_rejected: { icon: XCircle, cls: 'bg-rose-50 text-rose-600' },
  booking_cancelled: { icon: CalendarX, cls: 'bg-slate-100 text-slate-600' },
  booking_submitted: { icon: Send, cls: 'bg-blue-50 text-blue-600' },
  booking_request: { icon: ClipboardList, cls: 'bg-orange-50 text-orange-600' },
  slot_available: { icon: CalendarCheck, cls: 'bg-teal-50 text-teal-700' },
  lab_available: { icon: DoorOpen, cls: 'bg-emerald-50 text-emerald-600' },
  maintenance_warning: { icon: ShieldAlert, cls: 'bg-rose-50 text-rose-600' },
  defect_reported: { icon: Bug, cls: 'bg-orange-50 text-orange-600' },
  defect_updated: { icon: Wrench, cls: 'bg-blue-50 text-blue-600' },
  password_reset: { icon: KeyRound, cls: 'bg-navy-50 text-navy-700' },
};

export const notificationMeta = (type) => META[type] || { icon: Bell, cls: 'bg-slate-100 text-slate-600' };
