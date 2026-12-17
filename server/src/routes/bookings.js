const router = require('express').Router();
const config = require('../config');
const db = require('../db');
const { authenticate, requireRole } = require('../middleware/auth');
const { ApiError, asyncHandler, need, text } = require('../utils/http');
const { today, nowTime, nowStamp, isDate, isTime, toMin, hoursUntil, prettyDate } = require('../utils/time');
const { findProblem } = require('../services/schedule');
const { notify, adminIds, facultyInBlock } = require('../services/notify');
const { timetableOn } = require('../services/timetable');

router.use(authenticate);

const SELECT = `
  SELECT b.*, l.name AS lab_name, l.block AS lab_block, u.name AS faculty_name, u.email AS faculty_email,
         u.department AS faculty_department
  FROM bookings b
  JOIN laboratories l ON l.id = b.lab_id
  JOIN users u ON u.id = b.faculty_id`;

const isUpcoming = (b) =>
  ['pending', 'approved'].includes(b.status) && (b.booking_date > today() || (b.booking_date === today() && b.end_time > nowTime()));
const withFlags = (b) => ({ ...b, is_upcoming: isUpcoming(b) });

function validateSlot(body) {
  const labId = Number(body.lab_id);
  const date = text(body.booking_date);
  const start = text(body.start_time);
  const end = text(body.end_time);
  const purpose = text(body.purpose);
  const subject = text(body.subject);
  need(Number.isInteger(labId) && labId > 0, 'Please select a laboratory.');
  need(isDate(date), 'Please choose a valid date.');
  need(isTime(start), 'Please choose a start time.');
  need(isTime(end), 'Please choose an end time.');
  need(start < end, 'End time must be after the start time.');
  need(start >= config.openTime && end <= config.closeTime, `Bookings must be within lab hours (${config.openTime} - ${config.closeTime}).`);
  need(toMin(start) % config.slotMinutes === 0 && toMin(end) % config.slotMinutes === 0, `Times must be in ${config.slotMinutes}-minute steps.`);
  need(date >= today(), 'You cannot book a date in the past.');
  need(date > today() || start >= nowTime(), 'That start time has already passed today.');
  return { labId, date, start, end, purpose, subject };
}

/* ---------------------------- listing ---------------------------- */
router.get('/', requireRole('faculty', 'admin', 'lab_staff'), asyncHandler(async (req, res) => {
  const { tab, status, date, lab_id: labId, faculty_id: facultyId, q } = req.query;
  const where = [];
  const params = [];

  if (req.user.role === 'faculty') { where.push('b.faculty_id = ?'); params.push(req.user.id); }
  if (req.user.role === 'lab_staff') {
    where.push('l.staff_id = ?', "b.status IN ('pending','approved')");
    params.push(req.user.id);
  }
  if (status && ['pending', 'approved', 'rejected', 'cancelled'].includes(status)) { where.push('b.status = ?'); params.push(status); }
  if (date && isDate(date)) { where.push('b.booking_date = ?'); params.push(date); }
  if (labId) { where.push('b.lab_id = ?'); params.push(Number(labId)); }
  if (facultyId && req.user.role === 'admin') { where.push('b.faculty_id = ?'); params.push(Number(facultyId)); }
  if (q) { where.push('(b.purpose LIKE ? OR b.subject LIKE ? OR l.name LIKE ? OR u.name LIKE ?)'); params.push(...Array(4).fill(`%${q}%`)); }

  const upcomingSql = `b.status IN ('pending','approved') AND (b.booking_date > ? OR (b.booking_date = ? AND b.end_time > ?))`;
  const upcomingParams = [today(), today(), nowTime()];
  let order = 'b.booking_date DESC, b.start_time DESC';
  if (tab === 'upcoming') { where.push(upcomingSql); params.push(...upcomingParams); order = 'b.booking_date, b.start_time'; }
  if (tab === 'history') { where.push(`NOT (${upcomingSql})`); params.push(...upcomingParams); }

  const rows = await db.all(`${SELECT} ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY ${order} LIMIT 500`, params);
  res.json({ bookings: rows.map(withFlags) });
}));

/** Pre-submit check: tells the booking form about conflicts, maintenance and defect warnings. */
router.get('/check', requireRole('faculty'), asyncHandler(async (req, res) => {
  const labId = Number(req.query.lab_id);
  const lab = await db.get('SELECT * FROM laboratories WHERE id = ?', [labId]);
  if (!lab) throw new ApiError(404, 'Laboratory not found.');
  const date = text(req.query.date);
  const start = text(req.query.start);
  const end = text(req.query.end);

  const warnings = await db.all(
    `SELECT id, equipment_name, description, category, priority, status, reported_date
     FROM defects WHERE lab_id = ? AND status <> 'resolved' ORDER BY reported_date DESC`, [labId]);
  let problem = null;
  if (isDate(date) && isTime(start) && isTime(end) && start < end) problem = await findProblem(db, lab, date, start, end);
  else if (isDate(date)) problem = await findProblem(db, lab, date, '00:00', '00:01').then((p) => (p && p.code === 'maintenance' ? p : null));
  const classes = isDate(date) ? ((await timetableOn([labId], date))[labId] || []) : [];
  res.json({
    lab_status: lab.status, warnings, problem, can_book: !problem,
    timetable: classes.map((x) => ({ start_time: x.start_time, end_time: x.end_time, department: x.department, section: x.section, subject: x.subject })),
  });
}));

/* ---------------------------- create ---------------------------- */
router.post('/', requireRole('faculty'), asyncHandler(async (req, res) => {
  const s = validateSlot(req.body);
  need(s.purpose.length >= 5 && s.purpose.length <= 255, 'Please describe the purpose (5-255 characters).');
  need(s.subject.length >= 2 && s.subject.length <= 120, 'Please enter the subject or department.');

  const booking = await db.tx(async (t) => {
    const lab = await t.get(`SELECT * FROM laboratories WHERE id = ?${t.forUpdate}`, [s.labId]); // lock the lab row
    if (!lab) throw new ApiError(404, 'Laboratory not found.');
    const problem = await findProblem(t, lab, s.date, s.start, s.end);
    if (problem) throw new ApiError(409, problem.message, problem);
    const stamp = nowStamp();
    const { insertId } = await t.run(
      `INSERT INTO bookings (lab_id, faculty_id, booking_date, start_time, end_time, purpose, subject, status, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?)`,
      [s.labId, req.user.id, s.date, s.start, s.end, s.purpose, s.subject, stamp, stamp]
    );
    const when = `${prettyDate(s.date)}, ${s.start}-${s.end}`;
    await notify(t, await adminIds(t), {
      type: 'booking_request', title: 'New booking request',
      message: `${req.user.name} requested ${lab.name} (${lab.block}) on ${when} for "${s.purpose}".`,
      lab_id: lab.id, booking_id: insertId,
    });
    await notify(t, [req.user.id], {
      type: 'booking_submitted', title: 'Booking request submitted',
      message: `Your request for ${lab.name} on ${when} is waiting for approval.`,
      lab_id: lab.id, booking_id: insertId,
    });
    return insertId;
  });
  const [row] = await db.all(`${SELECT} WHERE b.id = ?`, [booking]);
  res.status(201).json({ booking: withFlags(row), message: 'Booking request submitted. You will be notified once it is reviewed.' });
}));

/* ---------------------------- approve / reject ---------------------------- */
router.patch('/:id/approve', requireRole('admin'), asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  await db.tx(async (t) => {
    const b = await t.get(`SELECT * FROM bookings WHERE id = ?${t.forUpdate}`, [id]);
    if (!b) throw new ApiError(404, 'Booking not found.');
    if (b.status !== 'pending') throw new ApiError(409, `This booking is already ${b.status}.`);
    if (!isUpcoming(b)) throw new ApiError(400, 'This booking time has already passed.');
    const lab = await t.get('SELECT * FROM laboratories WHERE id = ?', [b.lab_id]);
    const problem = await findProblem(t, lab, b.booking_date, b.start_time, b.end_time, b.id);
    if (problem) throw new ApiError(409, problem.message);
    await t.run("UPDATE bookings SET status = 'approved', reviewed_by = ?, admin_remarks = ?, updated_at = ? WHERE id = ?",
      [req.user.id, text(req.body.remarks) || null, nowStamp(), id]);
    await notify(t, [b.faculty_id], {
      type: 'booking_approved', title: 'Booking approved',
      message: `Your booking for ${lab.name} (${lab.block}) on ${prettyDate(b.booking_date)}, ${b.start_time}-${b.end_time} was approved.`,
      lab_id: lab.id, booking_id: id,
    });
  });
  const [row] = await db.all(`${SELECT} WHERE b.id = ?`, [id]);
  res.json({ booking: withFlags(row) });
}));

router.patch('/:id/reject', requireRole('admin'), asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const remarks = text(req.body.remarks);
  need(remarks.length >= 3, 'Please add a short reason for rejecting this request.');
  await db.tx(async (t) => {
    const b = await t.get(`SELECT * FROM bookings WHERE id = ?${t.forUpdate}`, [id]);
    if (!b) throw new ApiError(404, 'Booking not found.');
    if (b.status !== 'pending') throw new ApiError(409, `This booking is already ${b.status}.`);
    const lab = await t.get('SELECT * FROM laboratories WHERE id = ?', [b.lab_id]);
    await t.run("UPDATE bookings SET status = 'rejected', reviewed_by = ?, admin_remarks = ?, updated_at = ? WHERE id = ?",
      [req.user.id, remarks, nowStamp(), id]);
    await notify(t, [b.faculty_id], {
      type: 'booking_rejected', title: 'Booking rejected',
      message: `Your booking for ${lab.name} on ${prettyDate(b.booking_date)}, ${b.start_time}-${b.end_time} was rejected. Reason: ${remarks}`,
      lab_id: lab.id, booking_id: id,
    });
  });
  const [row] = await db.all(`${SELECT} WHERE b.id = ?`, [id]);
  res.json({ booking: withFlags(row) });
}));

/* ---------------------------- cancel ---------------------------- */
router.patch('/:id/cancel', requireRole('faculty', 'admin'), asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const reason = text(req.body.reason);
  need(reason.length <= 255, 'Reason is too long.');
  const byAdmin = req.user.role === 'admin';
  if (byAdmin) need(reason.length >= 3, 'Please give a reason for cancelling this booking.');

  await db.tx(async (t) => {
    const b = await t.get(`SELECT * FROM bookings WHERE id = ?${t.forUpdate}`, [id]);
    if (!b) throw new ApiError(404, 'Booking not found.');
    if (!byAdmin && b.faculty_id !== req.user.id) throw new ApiError(403, 'You can only cancel your own bookings.');
    if (!['pending', 'approved'].includes(b.status)) throw new ApiError(409, `This booking is already ${b.status}.`);
    if (!isUpcoming(b)) throw new ApiError(400, 'Bookings that have already finished cannot be cancelled.');

    const lab = await t.get('SELECT * FROM laboratories WHERE id = ?', [b.lab_id]);
    await t.run("UPDATE bookings SET status = 'cancelled', cancelled_by = ?, cancel_reason = ?, updated_at = ? WHERE id = ?",
      [req.user.id, reason || null, nowStamp(), id]);

    const when = `${prettyDate(b.booking_date)}, ${b.start_time}-${b.end_time}`;
    // 1. confirmation to the faculty member (or the notice that an admin cancelled it)
    await notify(t, [b.faculty_id], {
      type: 'booking_cancelled', title: byAdmin ? 'Booking cancelled by administrator' : 'Booking cancelled',
      message: byAdmin
        ? `Your booking for ${lab.name} on ${when} was cancelled by the administrator. Reason: ${reason}`
        : `You cancelled your booking for ${lab.name} on ${when}.`,
      lab_id: lab.id, booking_id: id,
    });
    // 2. let admins know when a faculty member cancels
    if (!byAdmin) {
      await notify(t, (await adminIds(t)).filter((x) => x !== req.user.id), {
        type: 'booking_cancelled', title: 'Booking cancelled',
        message: `${req.user.name} cancelled ${lab.name} on ${when}.${reason ? ` Reason: ${reason}` : ''}`,
        lab_id: lab.id, booking_id: id,
      });
    }
    // 3. same-day / short-notice cancellation -> tell the other faculty in the same block
    const hours = hoursUntil(b.booking_date, b.start_time);
    if (hours <= config.shortNoticeHours) {
      const recipients = await facultyInBlock(t, lab.block, b.faculty_id);
      const notice = hours > 1 ? `about ${Math.round(hours)} hours before the start` : hours > 0 ? 'less than an hour before the start' : 'after the session had started';
      await notify(t, recipients, {
        type: 'slot_available', title: `Slot available: ${lab.name}`,
        message: `${lab.name} (${lab.block}) is free on ${prettyDate(b.booking_date)} from ${b.start_time} to ${b.end_time}. The earlier booking was cancelled ${notice}${reason ? ` (reason: ${reason})` : ''}. Book it from the Lab Booking page.`,
        lab_id: lab.id, booking_id: id,
        meta: {
          lab_name: lab.name, block: lab.block, available_date: b.booking_date, available_from: b.start_time, available_to: b.end_time,
          cancellation: `Cancelled ${notice}`, reason: reason || null,
        },
      });
    }
  });
  const [row] = await db.all(`${SELECT} WHERE b.id = ?`, [id]);
  res.json({ booking: withFlags(row) });
}));

module.exports = router;
