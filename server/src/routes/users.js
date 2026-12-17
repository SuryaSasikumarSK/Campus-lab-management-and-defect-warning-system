const router = require('express').Router();
const bcrypt = require('bcryptjs');
const db = require('../db');
const { authenticate, requireRole, USER_FIELDS } = require('../middleware/auth');
const { ApiError, asyncHandler, need, text, EMAIL_RE } = require('../utils/http');
const { nowStamp } = require('../utils/time');
const { DEPARTMENTS, BLOCKS, ID_LABELS } = require('../constants');

const ROLES = ['student', 'faculty', 'lab_staff', 'admin'];

router.use(authenticate, requireRole('admin'));

router.get('/', asyncHandler(async (req, res) => {
  const { q, role, status } = req.query;
  const where = [];
  const params = [];
  if (q) { where.push('(name LIKE ? OR email LIKE ? OR username LIKE ? OR user_code LIKE ?)'); params.push(`%${q}%`, `%${q}%`, `%${q}%`, `%${q}%`); }
  if (role && ROLES.includes(role)) { where.push('role = ?'); params.push(role); }
  if (status === 'active') where.push('is_active = 1');
  if (status === 'inactive') where.push('is_active = 0');
  const users = await db.all(
    `SELECT ${USER_FIELDS} FROM users ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY is_active DESC, role, name`,
    params
  );
  res.json({ users });
}));

/**
 * `existing` (when editing) lets a legacy department/block that is no longer in the dropdown stay
 * unchanged, so editing an old user never forces a value on them.
 */
function validate(body, { creating, existing }) {
  const name = text(body.name);
  const email = text(body.email).toLowerCase();
  const role = text(body.role);
  need(name.length >= 2 && name.length <= 100, 'Name must be 2-100 characters.');
  need(EMAIL_RE.test(email), 'Enter a valid email address.');
  need(ROLES.includes(role), 'Choose a valid role.');

  // Roll Number / Faculty ID / Staff ID (admins sign in with e-mail or username and have none)
  const idLabel = ID_LABELS[role];
  const userCode = idLabel ? text(body.user_code).toUpperCase() : null;
  if (idLabel) need(/^[A-Z0-9._-]{3,30}$/.test(userCode), `${idLabel} must be 3-30 characters (letters, numbers, . _ -).`);

  // username is still stored (unique); for non-admin users it defaults to the ID
  let username = text(body.username).toLowerCase();
  const autoUsername = !username && !!idLabel;
  if (autoUsername) username = userCode.toLowerCase();
  need(/^[a-z0-9._-]{3,30}$/.test(username), 'Username must be 3-30 characters (letters, numbers, . _ -).');

  const password = typeof body.password === 'string' ? body.password : '';
  if (creating || password) {
    need(password.length >= 8, 'Password must be at least 8 characters.');
    need(/[A-Za-z]/.test(password) && /\d/.test(password), 'Password must contain letters and numbers.');
  }
  const phone = text(body.phone);
  need(!phone || /^[0-9+\-\s()]{7,20}$/.test(phone), 'Enter a valid phone number.');

  const department = text(body.department) || null;
  const block = text(body.block) || null;
  const keep = (value, current) => !value || (existing && value === current);
  if (role !== 'admin') need(department, 'Please select a department.');
  need(keep(department, existing?.department) || DEPARTMENTS.includes(department), 'Please choose a department from the list.');
  if (role === 'faculty' || role === 'lab_staff') need(block, 'Please select a block.');
  need(keep(block, existing?.block) || BLOCKS.includes(block), 'Please choose a block from the list.');

  return { name, email, username, autoUsername, userCode, role, password, phone: phone || null, department, block };
}

async function assertUnique(u, ignoreId = 0) {
  const clash = await db.get('SELECT email, username FROM users WHERE (email = ? OR username = ?) AND id <> ?', [u.email, u.username, ignoreId]);
  if (clash) throw new ApiError(409, clash.email === u.email ? 'That email is already registered.' : 'That username is already taken.');
  if (u.userCode) {
    const dup = await db.get('SELECT id FROM users WHERE role = ? AND user_code = ? AND id <> ?', [u.role, u.userCode, ignoreId]);
    if (dup) throw new ApiError(409, `That ${ID_LABELS[u.role]} is already registered.`);
  }
}

const activeAdmins = async () => (await db.get("SELECT COUNT(*) AS n FROM users WHERE role = 'admin' AND is_active = 1")).n;

/** A defaulted username (= the ID) may already belong to a user of another type; add the role to keep it unique. */
async function freeUsername(u) {
  if (!u.autoUsername || !(await db.get('SELECT id FROM users WHERE username = ?', [u.username]))) return;
  u.username = `${u.username}.${u.role}`.slice(0, 30);
}

router.post('/', asyncHandler(async (req, res) => {
  const u = validate(req.body, { creating: true });
  await freeUsername(u);
  await assertUnique(u);
  const stamp = nowStamp();
  const { insertId } = await db.run(
    `INSERT INTO users (name, email, username, user_code, password_hash, role, department, block, phone, is_active, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`,
    [u.name, u.email, u.username, u.userCode, await bcrypt.hash(u.password, 10), u.role, u.department, u.block, u.phone, stamp, stamp]
  );
  res.status(201).json({ user: await db.get(`SELECT ${USER_FIELDS} FROM users WHERE id = ?`, [insertId]) });
}));

router.put('/:id', asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const existing = await db.get('SELECT * FROM users WHERE id = ?', [id]);
  if (!existing) throw new ApiError(404, 'User not found.');
  const u = validate(req.body, { creating: false, existing });
  await assertUnique(u, id);
  if (existing.role === 'admin' && u.role !== 'admin' && (await activeAdmins()) <= 1) {
    throw new ApiError(400, 'At least one active administrator is required.');
  }
  const hash = u.password ? await bcrypt.hash(u.password, 10) : existing.password_hash;
  await db.run(
    `UPDATE users SET name = ?, email = ?, username = ?, user_code = ?, password_hash = ?, role = ?, department = ?, block = ?, phone = ?, updated_at = ? WHERE id = ?`,
    [u.name, u.email, u.username, u.userCode, hash, u.role, u.department, u.block, u.phone, nowStamp(), id]
  );
  res.json({ user: await db.get(`SELECT ${USER_FIELDS} FROM users WHERE id = ?`, [id]) });
}));

router.patch('/:id/active', asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const active = req.body.is_active ? 1 : 0;
  const existing = await db.get('SELECT * FROM users WHERE id = ?', [id]);
  if (!existing) throw new ApiError(404, 'User not found.');
  if (!active) {
    need(id !== req.user.id, 'You cannot deactivate your own account.');
    if (existing.role === 'admin' && (await activeAdmins()) <= 1) throw new ApiError(400, 'At least one active administrator is required.');
  }
  await db.run('UPDATE users SET is_active = ?, updated_at = ? WHERE id = ?', [active, nowStamp(), id]);
  res.json({ user: await db.get(`SELECT ${USER_FIELDS} FROM users WHERE id = ?`, [id]) });
}));

router.delete('/:id', asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const existing = await db.get('SELECT * FROM users WHERE id = ?', [id]);
  if (!existing) throw new ApiError(404, 'User not found.');
  need(id !== req.user.id, 'You cannot delete your own account.');
  if (existing.role === 'admin' && (await activeAdmins()) <= 1) throw new ApiError(400, 'At least one active administrator is required.');
  const used = await db.get(
    'SELECT (SELECT COUNT(*) FROM bookings WHERE faculty_id = ?) AS b, (SELECT COUNT(*) FROM defects WHERE reported_by = ?) AS d',
    [id, id]
  );
  if (used.b || used.d) {
    throw new ApiError(409, 'This user has bookings or defect reports on record. Deactivate the account instead of deleting it.');
  }
  await db.run('DELETE FROM users WHERE id = ?', [id]);
  res.json({ message: 'User deleted.' });
}));

module.exports = router;
