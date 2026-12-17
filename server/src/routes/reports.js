const router = require('express').Router();
const config = require('../config');
const db = require('../db');
const { authenticate, requireRole } = require('../middleware/auth');
const { asyncHandler } = require('../utils/http');
const { today, addDays, toMin, daysBetween } = require('../utils/time');

router.use(authenticate, requireRole('admin'));

const OPEN_HOURS = (toMin(config.closeTime) - toMin(config.openTime)) / 60;
const hoursOf = (b) => (toMin(b.end_time) - toMin(b.start_time)) / 60;
const shortDate = (s) => new Date(`${s}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });

/**
 * period=weekly  -> last 7 days, bucketed per day
 * period=monthly -> last 30 days, bucketed per week
 */
router.get('/', asyncHandler(async (req, res) => {
  const period = req.query.period === 'weekly' ? 'weekly' : 'monthly';
  const days = period === 'weekly' ? 7 : 30;
  const to = today();
  const from = addDays(to, -(days - 1));

  // buckets
  const buckets = [];
  const step = period === 'weekly' ? 1 : 7;
  for (let d = from; d <= to; d = addDays(d, step)) {
    const end = addDays(d, step - 1) > to ? to : addDays(d, step - 1);
    buckets.push({ start: d, end, label: period === 'weekly' ? shortDate(d) : `${shortDate(d)} - ${shortDate(end)}` });
  }
  const bucketOf = (date) => buckets.find((b) => date >= b.start && date <= b.end);

  const bookings = await db.all(
    `SELECT b.*, l.name AS lab_name FROM bookings b JOIN laboratories l ON l.id = b.lab_id
     WHERE b.booking_date BETWEEN ? AND ?`, [from, to]);
  const labs = await db.all('SELECT id, name, block, status FROM laboratories ORDER BY name');
  const defects = await db.all(
    `SELECT d.*, l.name AS lab_name FROM defects d JOIN laboratories l ON l.id = d.lab_id
     WHERE d.reported_date BETWEEN ? AND ? OR (d.resolved_at IS NOT NULL AND substr(d.resolved_at, 1, 10) BETWEEN ? AND ?)`,
    [from, to, from, to]);

  /* utilisation: approved hours / (open hours x days) */
  const utilization = labs.map((lab) => {
    const approved = bookings.filter((b) => b.lab_id === lab.id && b.status === 'approved');
    const hours = approved.reduce((s, b) => s + hoursOf(b), 0);
    return {
      lab_id: lab.id, lab_name: lab.name, block: lab.block,
      bookings: approved.length, hours: Math.round(hours * 10) / 10,
      utilization: Math.min(100, Math.round((hours / (OPEN_HOURS * days)) * 100)),
    };
  });
  const mostUsed = [...utilization].sort((a, b) => b.bookings - a.bookings || b.hours - a.hours).filter((l) => l.bookings > 0).slice(0, 5);

  /* booking statistics */
  const byStatus = ['approved', 'pending', 'rejected', 'cancelled'].map((status) => ({
    status, count: bookings.filter((b) => b.status === status).length,
  }));
  const bookingSeries = buckets.map((bk) => {
    const inB = bookings.filter((b) => b.booking_date >= bk.start && b.booking_date <= bk.end);
    return {
      label: bk.label,
      approved: inB.filter((b) => b.status === 'approved').length,
      pending: inB.filter((b) => b.status === 'pending').length,
      rejected: inB.filter((b) => b.status === 'rejected').length,
      cancelled: inB.filter((b) => b.status === 'cancelled').length,
    };
  });

  /* defect statistics */
  const reportedInRange = defects.filter((d) => d.reported_date >= from && d.reported_date <= to);
  const count = (list, key, values) => values.map((v) => ({ name: v, count: list.filter((d) => d[key] === v).length }));
  const resolvedDefects = defects.filter((d) => d.resolved_at);
  const avgDays = resolvedDefects.length
    ? Math.round((resolvedDefects.reduce((s, d) => s + Math.max(0, daysBetween(d.reported_date, d.resolved_at.slice(0, 10))), 0) / resolvedDefects.length) * 10) / 10
    : null;
  const defectSeries = buckets.map((bk) => ({
    label: bk.label,
    reported: defects.filter((d) => d.reported_date >= bk.start && d.reported_date <= bk.end).length,
    resolved: defects.filter((d) => d.resolved_at && d.resolved_at.slice(0, 10) >= bk.start && d.resolved_at.slice(0, 10) <= bk.end).length,
  }));
  const allActive = (await db.get("SELECT COUNT(*) AS n FROM defects WHERE status <> 'resolved'")).n;

  /* maintenance history (latest 25 entries) */
  const maintenance = await db.all(
    `SELECT m.id, m.record_type, m.title, m.notes, m.status, m.start_date, m.end_date, m.created_at,
            l.name AS lab_name, d.equipment_name, u.name AS performed_by_name
     FROM maintenance_records m
     JOIN laboratories l ON l.id = m.lab_id
     LEFT JOIN defects d ON d.id = m.defect_id
     LEFT JOIN users u ON u.id = m.performed_by
     ORDER BY m.created_at DESC, m.id DESC LIMIT 25`);

  res.json({
    period, from, to,
    summary: {
      total_bookings: bookings.length,
      approved_hours: Math.round(utilization.reduce((s, l) => s + l.hours, 0) * 10) / 10,
      avg_utilization: labs.length ? Math.round(utilization.reduce((s, l) => s + l.utilization, 0) / labs.length) : 0,
      defects_reported: reportedInRange.length,
      defects_resolved: resolvedDefects.filter((d) => d.resolved_at.slice(0, 10) >= from).length,
      active_defects: allActive,
      avg_resolution_days: avgDays,
    },
    utilization, mostUsed,
    bookings: { byStatus, series: bookingSeries },
    defects: {
      byStatus: count(defects.filter((d) => d.reported_date >= from), 'status', ['reported', 'under_maintenance', 'resolved']),
      byCategory: count(reportedInRange, 'category', ['computer', 'projector', 'network', 'electrical', 'hardware', 'other']),
      byPriority: count(reportedInRange, 'priority', ['low', 'medium', 'high', 'critical']),
      series: defectSeries,
    },
    maintenance,
  });
}));

module.exports = router;
