const router = require('express').Router();
const db = require('../db');
const { authenticate, requireRole } = require('../middleware/auth');
const { ApiError, asyncHandler, need, text, intOrNull } = require('../utils/http');
const { today, nowTime, nowStamp, addDays } = require('../utils/time');
const { labSummaries, changeLabStatus } = require('../services/labs');
const { maintenanceRecords, maintenanceOn } = require('../services/schedule');

router.use(authenticate);

const STATUSES = ['available', 'maintenance'];
const EQ_STATUSES = ['working', 'faulty', 'under_maintenance'];

router.get('/', asyncHandler(async (req, res) => {
  const { q, block, status, assigned } = req.query;
  const labs = await labSummaries({
    q: text(q), block: text(block), status: STATUSES.concat('occupied').includes(status) ? status : undefined,
    staffId: assigned === '1' && req.user.role === 'lab_staff' ? req.user.id : undefined,
  });
  res.json({ labs });
}));

router.get('/blocks', asyncHandler(async (req, res) => {
  const rows = await db.all('SELECT DISTINCT block FROM laboratories ORDER BY block');
  res.json({ blocks: rows.map((r) => r.block) });
}));

router.get('/:id', asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const [lab] = await labSummaries({ id });
  if (!lab) throw new ApiError(404, 'Laboratory not found.');

  const equipment = await db.all('SELECT * FROM equipment WHERE lab_id = ? ORDER BY name, equipment_code', [id]);
  const defects = await db.all(
    `SELECT id, equipment_name, description, category, priority, status, reported_date
     FROM defects WHERE lab_id = ? AND status <> 'resolved' ORDER BY reported_date DESC`, [id]);
  const showPeople = req.user.role !== 'student';
  const schedule = await db.all(
    `SELECT b.id, b.booking_date, b.start_time, b.end_time, b.status ${showPeople ? ', b.subject, u.name AS faculty_name' : ''}
     FROM bookings b JOIN users u ON u.id = b.faculty_id
     WHERE b.lab_id = ? AND b.status IN ('pending','approved') AND b.booking_date >= ? AND b.booking_date <= ?
       AND (b.booking_date > ? OR b.end_time > ?)
     ORDER BY b.booking_date, b.start_time`,
    [id, today(), addDays(today(), 7), today(), nowTime()]
  );
  const recs = (await maintenanceRecords([id]))[id] || [];
  res.json({ lab, equipment, defects, schedule, maintenance_active: maintenanceOn(lab, recs, today()) });
}));

/* ---------------------------- admin: labs ---------------------------- */
async function validateLab(body, ignoreId = 0) {
  const name = text(body.name);
  const block = text(body.block);
  const capacity = Number(body.capacity);
  const status = text(body.status) || 'available';
  const staffId = intOrNull(body.staff_id);
  need(name.length >= 2 && name.length <= 100, 'Laboratory name must be 2-100 characters.');
  need(block.length >= 1 && block.length <= 50, 'Please enter the block (e.g. MCA BLOCK).');
  need(Number.isInteger(capacity) && capacity >= 1 && capacity <= 500, 'Capacity must be a whole number between 1 and 500.');
  need(STATUSES.includes(status), 'Invalid laboratory status.');
  need(!Number.isNaN(staffId), 'Invalid lab staff selection.');
  if (staffId) {
    const staff = await db.get("SELECT id FROM users WHERE id = ? AND role = 'lab_staff' AND is_active = 1", [staffId]);
    need(staff, 'Selected lab staff member was not found.');
  }
  const dup = await db.get('SELECT id FROM laboratories WHERE name = ? AND id <> ?', [name, ignoreId]);
  if (dup) throw new ApiError(409, 'A laboratory with this name already exists.');
  return { name, block, capacity, status, staffId, location: text(body.location) || null, description: text(body.description) || null };
}

router.post('/', requireRole('admin'), asyncHandler(async (req, res) => {
  const l = await validateLab(req.body);
  const stamp = nowStamp();
  const { insertId } = await db.run(
    `INSERT INTO laboratories (name, block, location, capacity, description, status, staff_id, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, 'available', ?, ?, ?)`,
    [l.name, l.block, l.location, l.capacity, l.description, l.staffId, stamp, stamp]
  );
  if (l.status === 'maintenance') {
    await changeLabStatus({ id: insertId, name: l.name, block: l.block, status: 'available' }, 'maintenance', req.user, 'Set at creation');
  }
  res.status(201).json({ lab: (await labSummaries({ id: insertId }))[0] });
}));

router.put('/:id', requireRole('admin'), asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const lab = await db.get('SELECT * FROM laboratories WHERE id = ?', [id]);
  if (!lab) throw new ApiError(404, 'Laboratory not found.');
  const l = await validateLab(req.body, id);
  await db.run(
    'UPDATE laboratories SET name = ?, block = ?, location = ?, capacity = ?, description = ?, staff_id = ?, updated_at = ? WHERE id = ?',
    [l.name, l.block, l.location, l.capacity, l.description, l.staffId, nowStamp(), id]
  );
  if (l.status !== lab.status) {
    await changeLabStatus({ ...lab, name: l.name, block: l.block }, l.status, req.user, text(req.body.status_note));
  }
  res.json({ lab: (await labSummaries({ id }))[0] });
}));

router.delete('/:id', requireRole('admin'), asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const lab = await db.get('SELECT * FROM laboratories WHERE id = ?', [id]);
  if (!lab) throw new ApiError(404, 'Laboratory not found.');
  const upcoming = await db.get(
    `SELECT COUNT(*) AS n FROM bookings WHERE lab_id = ? AND status IN ('pending','approved')
     AND (booking_date > ? OR (booking_date = ? AND end_time > ?))`,
    [id, today(), today(), nowTime()]
  );
  if (upcoming.n) {
    throw new ApiError(409, `${lab.name} still has ${upcoming.n} upcoming booking(s). Cancel them first, or mark the lab as under maintenance instead.`);
  }
  await db.run('DELETE FROM laboratories WHERE id = ?', [id]);
  res.json({ message: `${lab.name} deleted.` });
}));

// Admin or the assigned lab staff can switch a lab in/out of maintenance.
router.patch('/:id/status', requireRole('admin', 'lab_staff'), asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const status = text(req.body.status);
  need(STATUSES.includes(status), 'Invalid laboratory status.');
  const lab = await db.get('SELECT * FROM laboratories WHERE id = ?', [id]);
  if (!lab) throw new ApiError(404, 'Laboratory not found.');
  if (req.user.role === 'lab_staff' && lab.staff_id !== req.user.id) {
    throw new ApiError(403, 'You can only change the status of laboratories assigned to you.');
  }
  await changeLabStatus(lab, status, req.user, text(req.body.note));
  res.json({ lab: (await labSummaries({ id }))[0] });
}));

/* --------------------------- admin: equipment --------------------------- */
function validateEquipment(body) {
  const name = text(body.name);
  const code = text(body.equipment_code).toUpperCase();
  const status = text(body.status) || 'working';
  need(name.length >= 2 && name.length <= 120, 'Equipment name must be 2-120 characters.');
  need(/^[A-Z0-9._-]{2,50}$/.test(code), 'Equipment ID must be 2-50 characters (letters, numbers, - _ .).');
  need(EQ_STATUSES.includes(status), 'Invalid equipment status.');
  return { name, code, status, category: text(body.category) || null };
}

router.post('/:id/equipment', requireRole('admin'), asyncHandler(async (req, res) => {
  const labId = Number(req.params.id);
  if (!(await db.get('SELECT id FROM laboratories WHERE id = ?', [labId]))) throw new ApiError(404, 'Laboratory not found.');
  const e = validateEquipment(req.body);
  if (await db.get('SELECT id FROM equipment WHERE equipment_code = ?', [e.code])) throw new ApiError(409, 'That equipment ID is already in use.');
  const { insertId } = await db.run(
    'INSERT INTO equipment (lab_id, name, equipment_code, category, status, created_at) VALUES (?, ?, ?, ?, ?, ?)',
    [labId, e.name, e.code, e.category, e.status, nowStamp()]
  );
  res.status(201).json({ equipment: await db.get('SELECT * FROM equipment WHERE id = ?', [insertId]) });
}));

router.put('/equipment/:eid', requireRole('admin'), asyncHandler(async (req, res) => {
  const eid = Number(req.params.eid);
  if (!(await db.get('SELECT id FROM equipment WHERE id = ?', [eid]))) throw new ApiError(404, 'Equipment not found.');
  const e = validateEquipment(req.body);
  if (await db.get('SELECT id FROM equipment WHERE equipment_code = ? AND id <> ?', [e.code, eid])) throw new ApiError(409, 'That equipment ID is already in use.');
  await db.run('UPDATE equipment SET name = ?, equipment_code = ?, category = ?, status = ? WHERE id = ?', [e.name, e.code, e.category, e.status, eid]);
  res.json({ equipment: await db.get('SELECT * FROM equipment WHERE id = ?', [eid]) });
}));

router.delete('/equipment/:eid', requireRole('admin'), asyncHandler(async (req, res) => {
  const { changes } = await db.run('DELETE FROM equipment WHERE id = ?', [Number(req.params.eid)]);
  if (!changes) throw new ApiError(404, 'Equipment not found.');
  res.json({ message: 'Equipment removed.' });
}));

module.exports = router;
