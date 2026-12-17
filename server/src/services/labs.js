const db = require('../db');
const { today, nowTime, prettyDate } = require('../utils/time');
const { dayName } = require('./timetable');
const { notify, adminIds, labStaffIds, facultyInBlock, facultyWithUpcomingBookings } = require('./notify');

/** Labs with live status (available / occupied now / maintenance) and defect counts. */
async function labSummaries({ q, block, status, id, staffId } = {}) {
  const where = [];
  const params = [];
  if (id) { where.push('l.id = ?'); params.push(id); }
  if (q) { where.push('(l.name LIKE ? OR l.block LIKE ?)'); params.push(`%${q}%`, `%${q}%`); }
  if (block) { where.push('l.block = ?'); params.push(block); }
  if (staffId) { where.push('l.staff_id = ?'); params.push(staffId); }

  const labs = await db.all(
    `SELECT l.*, u.name AS staff_name,
       (SELECT COUNT(*) FROM equipment e WHERE e.lab_id = l.id) AS equipment_count,
       (SELECT COUNT(*) FROM defects d WHERE d.lab_id = l.id AND d.status <> 'resolved') AS active_defects
     FROM laboratories l LEFT JOIN users u ON u.id = l.staff_id
     ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
     ORDER BY l.block, l.name`,
    params
  );
  const busyNow = await db.all(
    `SELECT DISTINCT lab_id FROM bookings
     WHERE status = 'approved' AND booking_date = ? AND start_time <= ? AND end_time > ?`,
    [today(), nowTime(), nowTime()]
  );
  const classNow = await db.all(
    `SELECT DISTINCT lab_id FROM timetable_entries WHERE day_of_week = ? AND start_time <= ? AND end_time > ?`,
    [dayName(today()), nowTime(), nowTime()]
  );
  const occupied = new Set([...busyNow, ...classNow].map((r) => r.lab_id));

  const result = labs.map((l) => ({
    ...l,
    current_status: l.status === 'maintenance' ? 'maintenance' : occupied.has(l.id) ? 'occupied' : 'available',
  }));
  return status ? result.filter((l) => l.current_status === status) : result;
}

/**
 * Switches a lab between available and maintenance, keeps the maintenance history
 * and sends the matching notifications.
 */
async function changeLabStatus(lab, newStatus, actor, note = '') {
  if (lab.status === newStatus) return;
  const stamp = today();

  await db.run('UPDATE laboratories SET status = ?, updated_at = ? WHERE id = ?', [newStatus, `${stamp} ${nowTime()}:00`, lab.id]);

  if (newStatus === 'maintenance') {
    await db.run(
      `INSERT INTO maintenance_records (lab_id, record_type, title, notes, status, start_date, performed_by, created_at)
       VALUES (?, 'lab_maintenance', ?, ?, 'ongoing', ?, ?, ?)`,
      [lab.id, 'Laboratory under maintenance', note || null, stamp, actor.id, `${stamp} ${nowTime()}:00`]
    );
    const bookers = await facultyWithUpcomingBookings(db, lab.id);
    const blockFaculty = await facultyInBlock(db, lab.block);
    const staff = await labStaffIds(db, lab.id);
    const admins = await adminIds(db);
    await notify(db, [...bookers, ...blockFaculty, ...staff, ...admins].filter((x) => x !== actor.id), {
      type: 'maintenance_warning',
      title: `${lab.name} is under maintenance`,
      message: `${lab.name} (${lab.block}) has entered maintenance${note ? `: ${note}` : '.'} It cannot be booked until it is back in service. If you have an upcoming booking here, please contact the department office.`,
      lab_id: lab.id,
    });
  } else {
    await db.run(
      `UPDATE maintenance_records SET status = 'completed', end_date = ?
       WHERE lab_id = ? AND record_type = 'lab_maintenance' AND status = 'ongoing'`,
      [stamp, lab.id]
    );
    const blockFaculty = await facultyInBlock(db, lab.block);
    const staff = await labStaffIds(db, lab.id);
    const admins = await adminIds(db);
    await notify(db, [...blockFaculty, ...staff, ...admins].filter((x) => x !== actor.id), {
      type: 'lab_available',
      title: `${lab.name} is available again`,
      message: `${lab.name} (${lab.block}) has finished maintenance and is open for bookings from ${prettyDate(stamp)}.`,
      lab_id: lab.id,
    });
  }
}

module.exports = { labSummaries, changeLabStatus };
