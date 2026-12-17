const { nowStamp, today, nowTime } = require('../utils/time');
const { placeholders } = require('../utils/http');

/**
 * Creates one in-app notification per recipient (duplicates and nulls are ignored).
 * `db` can be the database or a transaction object - both expose run().
 */
async function notify(db, userIds, { type, title, message, lab_id = null, booking_id = null, defect_id = null, meta = null }) {
  const ids = [...new Set((userIds || []).filter(Boolean))];
  const stamp = nowStamp();
  for (const id of ids) {
    await db.run(
      `INSERT INTO notifications (user_id, type, title, message, lab_id, booking_id, defect_id, meta, is_read, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?)`,
      [id, type, title, message, lab_id, booking_id, defect_id, meta ? JSON.stringify(meta) : null, stamp]
    );
  }
  return ids.length;
}

const ids = (rows) => rows.map((r) => r.id);

const adminIds = async (db) => ids(await db.all("SELECT id FROM users WHERE role = 'admin' AND is_active = 1"));

const labStaffIds = async (db, labId) =>
  ids(await db.all('SELECT u.id FROM laboratories l JOIN users u ON u.id = l.staff_id WHERE l.id = ? AND u.is_active = 1', [labId]));

const facultyInBlock = async (db, block, excludeId = 0) =>
  ids(await db.all("SELECT id FROM users WHERE role = 'faculty' AND is_active = 1 AND block = ? AND id <> ?", [block, excludeId]));

/** Faculty who still have a pending/approved booking in this lab from now on. */
async function facultyWithUpcomingBookings(db, labId) {
  const rows = await db.all(
    `SELECT DISTINCT faculty_id AS id FROM bookings
     WHERE lab_id = ? AND status IN ('pending','approved')
       AND (booking_date > ? OR (booking_date = ? AND end_time > ?))`,
    [labId, today(), today(), nowTime()]
  );
  return ids(rows);
}

module.exports = { notify, adminIds, labStaffIds, facultyInBlock, facultyWithUpcomingBookings, placeholders };
