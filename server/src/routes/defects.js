const router = require('express').Router();
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const multer = require('multer');
const config = require('../config');
const db = require('../db');
const { authenticate, requireRole } = require('../middleware/auth');
const { ApiError, asyncHandler, need, text, intOrNull } = require('../utils/http');
const { today, nowStamp, isDate } = require('../utils/time');
const { notify, adminIds, labStaffIds, facultyWithUpcomingBookings } = require('../services/notify');

const CATEGORIES = ['computer', 'projector', 'network', 'electrical', 'hardware', 'other'];
const PRIORITIES = ['low', 'medium', 'high', 'critical'];
const STATUSES = ['reported', 'under_maintenance', 'resolved'];
const STATUS_LABEL = { reported: 'Reported', under_maintenance: 'Under maintenance', resolved: 'Resolved' };

/* ---- image upload (optional, images only, max 3 MB) ---- */
fs.mkdirSync(config.uploadDir, { recursive: true });
const EXT = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp', 'image/gif': '.gif' };
const upload = multer({
  storage: multer.diskStorage({
    destination: config.uploadDir,
    filename: (req, file, cb) => cb(null, `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${EXT[file.mimetype] || '.img'}`),
  }),
  limits: { fileSize: 3 * 1024 * 1024 },
  fileFilter: (req, file, cb) =>
    EXT[file.mimetype] ? cb(null, true) : cb(new ApiError(400, 'Only JPG, PNG, WEBP or GIF images can be uploaded.')),
});
const removeFile = (file) => file && fs.unlink(file.path, () => {});

router.use(authenticate);

const SELECT = `
  SELECT d.*, l.name AS lab_name, l.block AS lab_block, u.name AS reported_by_name
  FROM defects d JOIN laboratories l ON l.id = d.lab_id JOIN users u ON u.id = d.reported_by`;

/** Lab staff may only touch labs assigned to them; admins may touch anything. */
async function assertCanManage(user, labId) {
  if (user.role === 'admin') return;
  const lab = await db.get('SELECT staff_id FROM laboratories WHERE id = ?', [labId]);
  if (!lab || lab.staff_id !== user.id) throw new ApiError(403, 'You can only manage defects for laboratories assigned to you.');
}

/* ---------------- warnings: visible to every signed-in role (students too) ---------------- */
router.get('/warnings', asyncHandler(async (req, res) => {
  const labs = await db.all(
    `SELECT l.id AS lab_id, l.name AS lab_name, l.block, m.start_date AS since, m.notes
     FROM laboratories l LEFT JOIN maintenance_records m
       ON m.lab_id = l.id AND m.record_type = 'lab_maintenance' AND m.status = 'ongoing'
     WHERE l.status = 'maintenance' ORDER BY l.block, l.name`);
  const defects = await db.all(
    `SELECT d.id, d.lab_id, l.name AS lab_name, l.block, d.equipment_name, d.description, d.category, d.priority AS severity,
            d.status, d.reported_date
     FROM defects d JOIN laboratories l ON l.id = d.lab_id
     WHERE d.status <> 'resolved'
     ORDER BY CASE d.priority WHEN 'critical' THEN 0 WHEN 'high' THEN 1 WHEN 'medium' THEN 2 ELSE 3 END, d.reported_date DESC`);
  res.json({
    labs_under_maintenance: labs.map((l) => ({ ...l, message: `${l.lab_name} is under maintenance${l.notes ? ` - ${l.notes}` : ''}.` })),
    defects: defects.map((d) => ({ ...d, message: `${d.equipment_name} in ${d.lab_name} (${d.block}): ${d.description}` })),
  });
}));

/* ---------------- staff & admin ---------------- */
router.use(requireRole('lab_staff', 'admin'));

router.get('/', asyncHandler(async (req, res) => {
  const { status, lab_id: labId, priority, category, q, view } = req.query;
  const where = [];
  const params = [];
  if (req.user.role === 'lab_staff') { where.push('l.staff_id = ?'); params.push(req.user.id); }
  if (view === 'active') where.push("d.status <> 'resolved'");
  if (view === 'history') where.push("d.status = 'resolved'");
  if (STATUSES.includes(status)) { where.push('d.status = ?'); params.push(status); }
  if (labId) { where.push('d.lab_id = ?'); params.push(Number(labId)); }
  if (PRIORITIES.includes(priority)) { where.push('d.priority = ?'); params.push(priority); }
  if (CATEGORIES.includes(category)) { where.push('d.category = ?'); params.push(category); }
  if (q) { where.push('(d.equipment_name LIKE ? OR d.equipment_code LIKE ? OR d.description LIKE ? OR l.name LIKE ?)'); params.push(...Array(4).fill(`%${q}%`)); }
  const rows = await db.all(
    `${SELECT} ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
     ORDER BY (d.status = 'resolved'), CASE d.priority WHEN 'critical' THEN 0 WHEN 'high' THEN 1 WHEN 'medium' THEN 2 ELSE 3 END, d.created_at DESC
     LIMIT 500`, params);
  res.json({ defects: rows });
}));

router.get('/:id', asyncHandler(async (req, res) => {
  const [defect] = await db.all(`${SELECT} WHERE d.id = ?`, [Number(req.params.id)]);
  if (!defect) throw new ApiError(404, 'Defect not found.');
  await assertCanManage(req.user, defect.lab_id);
  const history = await db.all(
    `SELECT m.id, m.title, m.notes, m.status, m.created_at, u.name AS performed_by_name
     FROM maintenance_records m LEFT JOIN users u ON u.id = m.performed_by
     WHERE m.defect_id = ? ORDER BY m.created_at DESC, m.id DESC`, [defect.id]);
  res.json({ defect, history });
}));

router.post('/', requireRole('lab_staff'), upload.single('image'), asyncHandler(async (req, res) => {
  try {
    const b = req.body;
    const labId = Number(b.lab_id);
    const equipmentId = intOrNull(b.equipment_id);
    const name = text(b.equipment_name);
    const code = text(b.equipment_code).toUpperCase();
    const description = text(b.description);
    const category = text(b.category);
    const priority = text(b.priority) || 'medium';
    const reported = text(b.reported_date) || today();
    need(Number.isInteger(labId) && labId > 0, 'Please select a laboratory.');
    need(name.length >= 2 && name.length <= 120, 'Please enter the equipment name.');
    need(code.length <= 50, 'Equipment ID is too long.');
    need(description.length >= 10 && description.length <= 2000, 'Describe the defect in at least 10 characters.');
    need(CATEGORIES.includes(category), 'Please choose a defect category.');
    need(PRIORITIES.includes(priority), 'Please choose a priority level.');
    need(isDate(reported) && reported <= today(), 'Date reported cannot be in the future.');

    const lab = await db.get('SELECT * FROM laboratories WHERE id = ?', [labId]);
    if (!lab) throw new ApiError(404, 'Laboratory not found.');
    await assertCanManage(req.user, labId);

    // link to a known equipment record when possible
    let equipment = null;
    if (equipmentId) equipment = await db.get('SELECT * FROM equipment WHERE id = ? AND lab_id = ?', [equipmentId, labId]);
    if (!equipment && code) equipment = await db.get('SELECT * FROM equipment WHERE equipment_code = ? AND lab_id = ?', [code, labId]);

    const stamp = nowStamp();
    const id = await db.tx(async (t) => {
      const { insertId } = await t.run(
        `INSERT INTO defects (lab_id, equipment_id, equipment_name, equipment_code, description, category, priority, status,
                              reported_by, reported_date, image_path, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'reported', ?, ?, ?, ?, ?)`,
        [labId, equipment ? equipment.id : null, name, code || (equipment && equipment.equipment_code) || null, description, category,
          priority, req.user.id, reported, req.file ? `/uploads/${req.file.filename}` : null, stamp, stamp]
      );
      if (equipment) await t.run("UPDATE equipment SET status = 'faulty' WHERE id = ?", [equipment.id]);
      await t.run(
        `INSERT INTO maintenance_records (lab_id, equipment_id, defect_id, record_type, title, notes, status, performed_by, created_at)
         VALUES (?, ?, ?, 'defect_update', 'Defect reported', ?, 'reported', ?, ?)`,
        [labId, equipment ? equipment.id : null, insertId, description, req.user.id, stamp]
      );
      return insertId;
    });

    const recipients = [...(await adminIds(db)), ...(await labStaffIds(db, labId))].filter((x) => x !== req.user.id);
    await notify(db, recipients, {
      type: 'defect_reported', title: `New defect: ${name}`,
      message: `${req.user.name} reported a ${priority}-priority ${category} issue with ${name} in ${lab.name} (${lab.block}): ${description}`,
      lab_id: labId, defect_id: id,
    });
    if (['high', 'critical'].includes(priority)) {
      await notify(db, await facultyWithUpcomingBookings(db, labId), {
        type: 'maintenance_warning', title: `Equipment problem in ${lab.name}`,
        message: `${name} in ${lab.name} (${lab.block}) has a ${priority}-priority issue: ${description} You have an upcoming booking in this lab.`,
        lab_id: labId, defect_id: id,
      });
    }
    const [defect] = await db.all(`${SELECT} WHERE d.id = ?`, [id]);
    res.status(201).json({ defect, message: 'Defect reported. Administrators have been notified.' });
  } catch (err) {
    removeFile(req.file);
    throw err;
  }
}));

/** Update status and/or add a maintenance note. */
router.patch('/:id', asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const status = text(req.body.status);
  const note = text(req.body.note);
  need(status || note, 'Choose a new status or write a maintenance note.');
  need(!status || STATUSES.includes(status), 'Invalid defect status.');
  need(note.length <= 2000, 'Note is too long.');

  const defect = await db.get('SELECT * FROM defects WHERE id = ?', [id]);
  if (!defect) throw new ApiError(404, 'Defect not found.');
  await assertCanManage(req.user, defect.lab_id);
  const lab = await db.get('SELECT * FROM laboratories WHERE id = ?', [defect.lab_id]);
  const changed = status && status !== defect.status;
  const newStatus = status || defect.status;
  const stamp = nowStamp();

  await db.tx(async (t) => {
    if (changed) {
      await t.run('UPDATE defects SET status = ?, resolved_at = ?, updated_at = ? WHERE id = ?',
        [newStatus, newStatus === 'resolved' ? stamp : null, stamp, id]);
      if (defect.equipment_id) {
        let eqStatus = newStatus === 'under_maintenance' ? 'under_maintenance' : 'faulty';
        if (newStatus === 'resolved') {
          const other = await t.get("SELECT COUNT(*) AS n FROM defects WHERE equipment_id = ? AND status <> 'resolved' AND id <> ?", [defect.equipment_id, id]);
          eqStatus = other.n ? 'faulty' : 'working';
        }
        await t.run('UPDATE equipment SET status = ? WHERE id = ?', [eqStatus, defect.equipment_id]);
      }
    } else {
      await t.run('UPDATE defects SET updated_at = ? WHERE id = ?', [stamp, id]);
    }
    await t.run(
      `INSERT INTO maintenance_records (lab_id, equipment_id, defect_id, record_type, title, notes, status, performed_by, created_at)
       VALUES (?, ?, ?, 'defect_update', ?, ?, ?, ?, ?)`,
      [defect.lab_id, defect.equipment_id, id,
        changed ? `Status changed to ${STATUS_LABEL[newStatus]}` : 'Maintenance note added', note || null, newStatus, req.user.id, stamp]
    );
  });

  if (changed) {
    const recipients = [...(await adminIds(db)), ...(await labStaffIds(db, defect.lab_id)), defect.reported_by].filter((x) => x !== req.user.id);
    await notify(db, recipients, {
      type: 'defect_updated', title: `Defect ${STATUS_LABEL[newStatus].toLowerCase()}: ${defect.equipment_name}`,
      message: `${defect.equipment_name} in ${lab.name} (${lab.block}) is now "${STATUS_LABEL[newStatus]}".${note ? ` Note: ${note}` : ''}`,
      lab_id: defect.lab_id, defect_id: id,
    });
    if (newStatus === 'under_maintenance' && ['high', 'critical'].includes(defect.priority)) {
      await notify(db, (await facultyWithUpcomingBookings(db, defect.lab_id)), {
        type: 'maintenance_warning', title: `Maintenance in progress: ${lab.name}`,
        message: `${defect.equipment_name} in ${lab.name} (${lab.block}) is under maintenance. You have an upcoming booking in this lab - some equipment may be unavailable.`,
        lab_id: defect.lab_id, defect_id: id,
      });
    }
  }
  const [updated] = await db.all(`${SELECT} WHERE d.id = ?`, [id]);
  res.json({ defect: updated });
}));

module.exports = router;
