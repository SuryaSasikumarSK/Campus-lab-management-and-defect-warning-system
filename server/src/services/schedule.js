/**
 * Availability maths shared by the availability list, the calendar and the booking checks.
 * Everything is computed from real rows: bookings + maintenance records.
 */
const config = require('../config');
const db = require('../db');
const { toMin, fromMin, today, nowMin } = require('../utils/time');
const { placeholders } = require('../utils/http');
const { timetableClash, describe } = require('./timetable');

const OPEN = toMin(config.openTime);
const CLOSE = toMin(config.closeTime);

/** A maintenance record covers [start_date, end_date) - open ended while still ongoing. */
const covers = (rec, date) => rec.start_date <= date && (!rec.end_date || date < rec.end_date);

function maintenanceOn(lab, records, date) {
  if (records.some((r) => covers(r, date))) return true;
  return lab.status === 'maintenance' && date >= today();
}

async function maintenanceRecords(labIds, client = db) {
  if (!labIds.length) return {};
  const rows = await client.all(
    `SELECT * FROM maintenance_records WHERE record_type = 'lab_maintenance' AND lab_id IN (${placeholders(labIds)})`,
    labIds
  );
  const map = {};
  rows.forEach((r) => (map[r.lab_id] ||= []).push(r));
  return map;
}

/**
 * Computes one lab on one date.
 * `bookings` = active (pending/approved) bookings of that lab on that date.
 * `timetable` = regular weekly classes of that lab that fall on that weekday.
 */
function computeDay(date, lab, bookings, records, timetable = []) {
  const maintenance = maintenanceOn(lab, records, date);
  const isToday = date === today();
  const isPast = date < today();
  const busy = [...bookings, ...timetable]
    .map((b) => [toMin(b.start_time), toMin(b.end_time)])
    .sort((a, b) => a[0] - b[0]);

  const free = [];
  if (!maintenance && !isPast) {
    let cur = OPEN;
    if (isToday) cur = Math.max(OPEN, Math.ceil(nowMin() / config.slotMinutes) * config.slotMinutes);
    for (const [s, e] of busy) {
      if (e <= cur) continue;
      if (s > cur) free.push([cur, Math.min(s, CLOSE)]);
      cur = Math.max(cur, e);
      if (cur >= CLOSE) break;
    }
    if (cur < CLOSE) free.push([cur, CLOSE]);
  }

  const slots = [];
  for (let a = OPEN; a < CLOSE; a += 60) {
    const b = Math.min(a + 60, CLOSE);
    const overlaps = (status) =>
      bookings.some((x) => x.status === status && toMin(x.start_time) < b && toMin(x.end_time) > a);
    const inClass = timetable.some((x) => toMin(x.start_time) < b && toMin(x.end_time) > a);
    let state = 'available';
    if (maintenance) state = 'maintenance';
    else if (inClass) state = 'timetable';
    else if (overlaps('approved')) state = 'booked';
    else if (overlaps('pending')) state = 'pending';
    else if (isPast || (isToday && b <= nowMin())) state = 'past';
    slots.push({ start: fromMin(a), end: fromMin(b), state });
  }

  return {
    maintenance,
    free: free.filter(([s, e]) => e > s).map(([s, e]) => ({ start: fromMin(s), end: fromMin(e) })),
    slots,
  };
}

/**
 * Reasons a booking can't be placed: maintenance, a regular timetable class, or another booking.
 * Returns null when the slot is free. Used by every booking path (create, pre-check, approve).
 */
async function findProblem(t, lab, date, start, end, excludeId = 0) {
  const recs = (await maintenanceRecords([lab.id], t))[lab.id] || [];
  if (maintenanceOn(lab, recs, date)) {
    return { code: 'maintenance', message: `${lab.name} is under maintenance on this date and cannot be booked.` };
  }
  const cls = await timetableClash(t, lab.id, date, start, end);
  if (cls) {
    return {
      code: 'timetable',
      message: `${lab.name} is occupied by ${describe(cls)} (regular timetable) from ${cls.start_time} to ${cls.end_time} on this day of the week.`,
      conflict: { id: cls.id, start_time: cls.start_time, end_time: cls.end_time, department: cls.department, section: cls.section },
    };
  }
  const clash = await t.get(
    `SELECT id, start_time, end_time, status FROM bookings
     WHERE lab_id = ? AND booking_date = ? AND status IN ('pending','approved')
       AND start_time < ? AND end_time > ? AND id <> ? LIMIT 1`,
    [lab.id, date, end, start, excludeId]
  );
  if (clash) {
    return {
      code: 'conflict',
      message: `${lab.name} is already ${clash.status === 'approved' ? 'booked' : 'requested'} from ${clash.start_time} to ${clash.end_time} on this date.`,
      conflict: clash,
    };
  }
  return null;
}

module.exports = { OPEN, CLOSE, computeDay, maintenanceOn, maintenanceRecords, findProblem };
