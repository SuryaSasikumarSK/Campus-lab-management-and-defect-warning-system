/**
 * Regular lab timetable.
 *  - Everyone who is signed in can READ it (it is what makes labs show as occupied).
 *  - Only Lab Staff can create, edit or delete entries. Admin, Faculty and Students get 403.
 */
const router = require('express').Router();
const config = require('../config');
const db = require('../db');
const { authenticate, requireRole } = require('../middleware/auth');
const { ApiError, asyncHandler, need, text } = require('../utils/http');
const { isTime, nowStamp, today, nowTime, addDays } = require('../utils/time');
const { DEPARTMENTS, SECTIONS, DAYS } = require('../constants');
const { ENTRY_SELECT, dayName, describe } = require('../services/timetable');

router.use(authenticate);

router.get('/', asyncHandler(async (req, res) => {
  const { lab_id: labId, department, section, day } = req.query;
  const where = [];
  const params = [];
  if (labId) { where.push('t.lab_id = ?'); params.push(Number(labId)); }
  if (department && DEPARTMENTS.includes(department)) { where.push('t.department = ?'); params.push(department); }
  if (section && SECTIONS.includes(section)) { where.push('t.section = ?'); params.push(section); }
  if (day && DAYS.includes(day)) { where.push('t.day_of_week = ?'); params.push(day); }
  const rows = await db.all(`${ENTRY_SELECT} ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY l.name, t.start_time`, params);
  const order = (d) => DAYS.indexOf(d);
  rows.sort((a, b) => a.lab_name.localeCompare(b.lab_name) || order(a.day_of_week) - order(b.day_of_week) || a.start_time.localeCompare(b.start_time));
  res.json({ entries: rows });
}));

function validate(body) {
  const labId = Number(body.lab_id);
  const department = text(body.department);
  const section = text(body.section);
  const day = text(body.day_of_week);
  const start = text(body.start_time);
  const end = text(body.end_time);
  const subject = text(body.subject);
  need(DEPARTMENTS.includes(department), 'Please select a department.');
  need(SECTIONS.includes(section), 'Please select a section.');
  need(Number.isInteger(labId) && labId > 0, 'Please select a laboratory.');
  need(DAYS.includes(day), 'Please select a day.');
  need(isTime(start), 'Please enter a valid start time.');
  need(isTime(end), 'Please enter a valid end time.');
  need(start < end, 'End time must be after the start time.');
  need(start >= config.openTime && end <= config.closeTime, `Timetable entries must be within lab hours (${config.openTime} - ${config.closeTime}).`);
  need(subject.length <= 120, 'Subject is too long (max 120 characters).');
  return { labId, department, section, day, start, end, subject: subject || null };
}

/** Rejects overlaps: the lab cannot hold two classes at once, and a class cannot be in two labs at once. */
async function assertNoOverlap(t, e, ignoreId = 0) {
  const labClash = await t.get(
    `SELECT t.*, l.name AS lab_name FROM timetable_entries t JOIN laboratories l ON l.id = t.lab_id
     WHERE t.lab_id = ? AND t.day_of_week = ? AND t.start_time < ? AND t.end_time > ? AND t.id <> ? LIMIT 1`,
    [e.labId, e.day, e.end, e.start, ignoreId]
  );
  if (labClash) {
    throw new ApiError(409, `${labClash.lab_name} is already occupied by ${describe(labClash)} on ${e.day} from ${labClash.start_time} to ${labClash.end_time}.`);
  }
  const classClash = await t.get(
    `SELECT t.*, l.name AS lab_name FROM timetable_entries t JOIN laboratories l ON l.id = t.lab_id
     WHERE t.department = ? AND t.section = ? AND t.day_of_week = ? AND t.start_time < ? AND t.end_time > ? AND t.id <> ? LIMIT 1`,
    [e.department, e.section, e.day, e.end, e.start, ignoreId]
  );
  if (classClash) {
    throw new ApiError(409, `${e.department} Section ${e.section} already has a class in ${classClash.lab_name} on ${e.day} from ${classClash.start_time} to ${classClash.end_time}.`);
  }
}

/** Existing pending/approved bookings that now overlap this weekly class (kept, but reported to the staff member). */
async function clashingBookings(t, e) {
  const rows = await t.all(
    `SELECT id, booking_date, start_time, end_time, status FROM bookings
     WHERE lab_id = ? AND status IN ('pending','approved') AND booking_date >= ? AND start_time < ? AND end_time > ?
     ORDER BY booking_date, start_time`,
    [e.labId, today(), e.end, e.start]
  );
  return rows.filter((b) => dayName(b.booking_date) === e.day && (b.booking_date > today() || b.end_time > nowTime()));
}

const save = (isUpdate) => asyncHandler(async (req, res) => {
  const e = validate(req.body);
  const id = Number(req.params.id) || 0;
  const result = await db.tx(async (t) => {
    const lab = await t.get(`SELECT id, name FROM laboratories WHERE id = ?${t.forUpdate}`, [e.labId]); // serialise writers per lab
    if (!lab) throw new ApiError(404, 'Laboratory not found.');
    if (isUpdate && !(await t.get('SELECT id FROM timetable_entries WHERE id = ?', [id]))) throw new ApiError(404, 'Timetable entry not found.');
    await assertNoOverlap(t, e, id);
    const stamp = nowStamp();
    let entryId = id;
    if (isUpdate) {
      await t.run(
        `UPDATE timetable_entries SET lab_id = ?, department = ?, section = ?, day_of_week = ?, start_time = ?, end_time = ?, subject = ?, updated_at = ? WHERE id = ?`,
        [e.labId, e.department, e.section, e.day, e.start, e.end, e.subject, stamp, id]
      );
    } else {
      ({ insertId: entryId } = await t.run(
        `INSERT INTO timetable_entries (lab_id, department, section, day_of_week, start_time, end_time, subject, created_by, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [e.labId, e.department, e.section, e.day, e.start, e.end, e.subject, req.user.id, stamp, stamp]
      ));
    }
    return { entryId, affected: await clashingBookings(t, e) };
  });
  const entry = await db.get(`${ENTRY_SELECT} WHERE t.id = ?`, [result.entryId]);
  res.status(isUpdate ? 200 : 201).json({
    entry,
    affected_bookings: result.affected,
    message: isUpdate ? 'Timetable entry updated.' : 'Timetable entry saved.',
  });
});

router.post('/', requireRole('lab_staff'), save(false));
router.put('/:id', requireRole('lab_staff'), save(true));

router.delete('/:id', requireRole('lab_staff'), asyncHandler(async (req, res) => {
  const { changes } = await db.run('DELETE FROM timetable_entries WHERE id = ?', [Number(req.params.id)]);
  if (!changes) throw new ApiError(404, 'Timetable entry not found.');
  res.json({ message: 'Timetable entry deleted.' });
}));

module.exports = router;
