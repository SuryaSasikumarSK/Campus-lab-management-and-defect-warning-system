const router = require('express').Router();
const config = require('../config');
const db = require('../db');
const { authenticate } = require('../middleware/auth');
const { ApiError, asyncHandler, need, text, placeholders } = require('../utils/http');
const { isDate, isTime, toMin, addDays, daysBetween, today } = require('../utils/time');
const { labSummaries } = require('../services/labs');
const { computeDay, maintenanceRecords } = require('../services/schedule');
const { timetableOn, timetableForLab, dayName } = require('../services/timetable');

router.use(authenticate);

const showPeople = (user) => user.role !== 'student'; // students get an anonymous, read-only view

/** All labs for one date: slot grid, busy ranges, free ranges. Powers the Availability page. */
router.get('/availability', asyncHandler(async (req, res) => {
  const date = text(req.query.date) || today();
  need(isDate(date), 'Choose a valid date.');
  const from = text(req.query.time_from);
  const to = text(req.query.time_to);
  const windowGiven = from && to;
  if (windowGiven) {
    need(isTime(from) && isTime(to), 'Choose a valid time range.');
    need(from < to, 'End time must be after the start time.');
  }

  const labs = await labSummaries({ q: text(req.query.q), block: text(req.query.block) });
  const ids = labs.map((l) => l.id);
  const bookings = ids.length
    ? await db.all(
        `SELECT b.id, b.lab_id, b.start_time, b.end_time, b.status, b.subject, u.name AS faculty_name
         FROM bookings b JOIN users u ON u.id = b.faculty_id
         WHERE b.booking_date = ? AND b.status IN ('pending','approved') AND b.lab_id IN (${placeholders(ids)})
         ORDER BY b.start_time`, [date, ...ids])
    : [];
  const recs = await maintenanceRecords(ids);
  const classes = await timetableOn(ids, date);

  let out = labs.map((lab) => {
    const mine = bookings.filter((b) => b.lab_id === lab.id);
    const tt = classes[lab.id] || [];
    const day = computeDay(date, lab, mine, recs[lab.id] || [], tt);
    const free_in_window = windowGiven
      ? day.free.some((f) => toMin(f.start) <= toMin(from) && toMin(f.end) >= toMin(to))
      : null;
    return {
      ...lab,
      date_state: day.maintenance ? 'maintenance' : day.free.length ? 'available' : 'full',
      slots: day.slots,
      free_ranges: day.free,
      free_in_window,
      timetable: tt.map((x) => ({
        id: x.id, start_time: x.start_time, end_time: x.end_time, department: x.department, section: x.section, subject: x.subject,
      })),
      bookings: mine.map((b) => ({
        id: b.id, start_time: b.start_time, end_time: b.end_time, status: b.status,
        ...(showPeople(req.user) ? { subject: b.subject, faculty_name: b.faculty_name } : {}),
      })),
    };
  });
  if (req.query.available_only === '1') out = out.filter((l) => (windowGiven ? l.free_in_window : l.free_ranges.length > 0));

  res.json({ date, open_time: config.openTime, close_time: config.closeTime, labs: out });
}));

/** One lab across a date range: booked / pending / maintenance / available events for the calendar. */
router.get('/calendar', asyncHandler(async (req, res) => {
  const labId = Number(req.query.lab_id);
  need(labId, 'Choose a laboratory.');
  const from = text(req.query.from);
  const to = text(req.query.to);
  need(isDate(from) && isDate(to) && from <= to, 'Invalid date range.');
  if (daysBetween(from, to) > 62) throw new ApiError(400, 'Please request at most two months at a time.');

  const [lab] = await labSummaries({ id: labId });
  if (!lab) throw new ApiError(404, 'Laboratory not found.');
  const bookings = await db.all(
    `SELECT b.id, b.booking_date, b.start_time, b.end_time, b.status, b.subject, b.purpose, u.name AS faculty_name
     FROM bookings b JOIN users u ON u.id = b.faculty_id
     WHERE b.lab_id = ? AND b.status IN ('pending','approved') AND b.booking_date BETWEEN ? AND ?
     ORDER BY b.booking_date, b.start_time`, [labId, from, to]);
  const recs = (await maintenanceRecords([labId]))[labId] || [];
  const weekly = await timetableForLab(labId);

  const events = [];
  for (let d = from; d <= to; d = addDays(d, 1)) {
    const todays = bookings.filter((b) => b.booking_date === d);
    const classes = weekly.filter((x) => x.day_of_week === dayName(d));
    const day = computeDay(d, lab, todays, recs, classes);
    if (day.maintenance) {
      events.push({ id: `m-${d}`, type: 'maintenance', date: d, start: config.openTime, end: config.closeTime });
      continue;
    }
    classes.forEach((x) =>
      events.push({
        id: `t-${x.id}-${d}`, type: 'timetable', date: d, start: x.start_time, end: x.end_time,
        department: x.department, section: x.section, subject: x.subject,
      }));
    todays.forEach((b) =>
      events.push({
        id: `b-${b.id}`, booking_id: b.id, type: b.status === 'approved' ? 'booked' : 'pending',
        date: d, start: b.start_time, end: b.end_time,
        ...(showPeople(req.user) ? { faculty_name: b.faculty_name, subject: b.subject } : {}),
      }));
    day.free.forEach((f, i) => events.push({ id: `a-${d}-${i}`, type: 'available', date: d, start: f.start, end: f.end }));
  }
  res.json({ lab: { id: lab.id, name: lab.name, block: lab.block, status: lab.status }, open_time: config.openTime, close_time: config.closeTime, events });
}));

module.exports = router;
