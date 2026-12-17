const router = require('express').Router();
const db = require('../db');
const { authenticate } = require('../middleware/auth');
const { asyncHandler } = require('../utils/http');
const { today, nowTime, addDays } = require('../utils/time');
const { labSummaries } = require('../services/labs');

router.use(authenticate);

const upcomingSql = `b.status IN ('pending','approved') AND (b.booking_date > ? OR (b.booking_date = ? AND b.end_time > ?))`;
const upcomingParams = () => [today(), today(), nowTime()];

const labCounts = (labs) => ({
  total_labs: labs.length,
  available_labs: labs.filter((l) => l.current_status === 'available').length,
  occupied_labs: labs.filter((l) => l.current_status === 'occupied').length,
  maintenance_labs: labs.filter((l) => l.current_status === 'maintenance').length,
});

async function warningsPreview() {
  return db.all(
    `SELECT d.id, d.equipment_name, d.description, d.priority AS severity, d.status, d.reported_date, l.name AS lab_name, l.block
     FROM defects d JOIN laboratories l ON l.id = d.lab_id WHERE d.status <> 'resolved'
     ORDER BY CASE d.priority WHEN 'critical' THEN 0 WHEN 'high' THEN 1 WHEN 'medium' THEN 2 ELSE 3 END, d.reported_date DESC LIMIT 5`);
}

router.get('/', asyncHandler(async (req, res) => {
  const { role, id } = req.user;
  const labs = await labSummaries();

  if (role === 'student') {
    return res.json({
      role, stats: { ...labCounts(labs), active_warnings: (await db.get("SELECT COUNT(*) AS n FROM defects WHERE status <> 'resolved'")).n },
      labs: labs.slice(0, 6), warnings: await warningsPreview(),
    });
  }

  if (role === 'faculty') {
    const mine = await db.all(
      `SELECT b.id, b.booking_date, b.start_time, b.end_time, b.status, b.purpose, l.name AS lab_name, l.block AS lab_block
       FROM bookings b JOIN laboratories l ON l.id = b.lab_id
       WHERE b.faculty_id = ? AND ${upcomingSql} ORDER BY b.booking_date, b.start_time`, [id, ...upcomingParams()]);
    const notifications = await db.all('SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC, id DESC LIMIT 5', [id]);
    return res.json({
      role,
      stats: {
        ...labCounts(labs), my_active_bookings: mine.length,
        upcoming_bookings: mine.filter((b) => b.status === 'approved').length,
      },
      upcoming: mine.slice(0, 5),
      notifications: notifications.map((n) => ({ ...n, meta: n.meta ? JSON.parse(n.meta) : null })),
      warnings: await warningsPreview(),
    });
  }

  if (role === 'lab_staff') {
    const myLabs = labs.filter((l) => l.staff_id === id);
    const labIds = myLabs.map((l) => l.id);
    const defectRows = await db.all(
      `SELECT d.id, d.equipment_name, d.description, d.priority, d.status, d.reported_date, l.name AS lab_name, l.block
       FROM defects d JOIN laboratories l ON l.id = d.lab_id WHERE l.staff_id = ?
       ORDER BY CASE d.priority WHEN 'critical' THEN 0 WHEN 'high' THEN 1 WHEN 'medium' THEN 2 ELSE 3 END, d.created_at DESC`, [id]);
    const upcoming = labIds.length
      ? await db.all(
          `SELECT b.id, b.booking_date, b.start_time, b.end_time, b.status, b.subject, l.name AS lab_name, u.name AS faculty_name
           FROM bookings b JOIN laboratories l ON l.id = b.lab_id JOIN users u ON u.id = b.faculty_id
           WHERE l.staff_id = ? AND ${upcomingSql} AND b.booking_date <= ?
           ORDER BY b.booking_date, b.start_time LIMIT 20`, [id, ...upcomingParams(), addDays(today(), 14)])
      : [];
    return res.json({
      role,
      stats: {
        assigned_labs: myLabs.length,
        active_defects: defectRows.filter((d) => d.status !== 'resolved').length,
        resolved_defects: defectRows.filter((d) => d.status === 'resolved').length,
        maintenance_labs: myLabs.filter((l) => l.status === 'maintenance').length,
        upcoming_bookings: upcoming.length,
      },
      labs: myLabs,
      active_defects: defectRows.filter((d) => d.status !== 'resolved').slice(0, 6),
      upcoming: upcoming.slice(0, 6),
    });
  }

  // admin / HOD
  const count = async (sql, p = []) => (await db.get(sql, p)).n;
  const pending = await db.all(
    `SELECT b.id, b.booking_date, b.start_time, b.end_time, b.purpose, l.name AS lab_name, u.name AS faculty_name
     FROM bookings b JOIN laboratories l ON l.id = b.lab_id JOIN users u ON u.id = b.faculty_id
     WHERE b.status = 'pending' AND ${upcomingSql} ORDER BY b.booking_date, b.start_time LIMIT 6`, upcomingParams());
  const pendingCount = await count(
    `SELECT COUNT(*) AS n FROM bookings b WHERE b.status = 'pending' AND (b.booking_date > ? OR (b.booking_date = ? AND b.end_time > ?))`, upcomingParams());

  const start = addDays(today(), -6);
  const recent = await db.all("SELECT booking_date, status FROM bookings WHERE booking_date BETWEEN ? AND ? AND status IN ('approved','pending')", [start, today()]);
  const trend = [];
  for (let i = 0; i < 7; i++) {
    const d = addDays(start, i);
    trend.push({
      date: d,
      label: new Date(`${d}T00:00:00`).toLocaleDateString('en-IN', { weekday: 'short' }),
      bookings: recent.filter((r) => r.booking_date === d).length,
    });
  }
  const defectStatus = await db.all('SELECT status, COUNT(*) AS count FROM defects GROUP BY status');

  res.json({
    role,
    stats: {
      total_users: await count('SELECT COUNT(*) AS n FROM users'),
      total_labs: labs.length,
      total_bookings: await count('SELECT COUNT(*) AS n FROM bookings'),
      available_labs: labs.filter((l) => l.current_status === 'available').length,
      active_defects: await count("SELECT COUNT(*) AS n FROM defects WHERE status <> 'resolved'"),
      maintenance_labs: labs.filter((l) => l.current_status === 'maintenance').length,
      pending_approvals: pendingCount,
    },
    pending, trend, defectStatus, warnings: await warningsPreview(),
  });
}));

module.exports = router;
