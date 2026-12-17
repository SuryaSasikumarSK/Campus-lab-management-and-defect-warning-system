const router = require('express').Router();
const bcrypt = require('bcryptjs');
const db = require('../db');
const { authenticate, signToken, USER_FIELDS } = require('../middleware/auth');
const { ApiError, asyncHandler, need, text } = require('../utils/http');
const { nowStamp } = require('../utils/time');
const { notify, adminIds } = require('../services/notify');
const { DEPARTMENTS, ID_LABELS } = require('../constants');

// Very small in-memory brute-force guard: 20 attempts / 15 minutes per IP.
const attempts = new Map();
function loginGuard(req, res, next) {
  const now = Date.now();
  const rec = attempts.get(req.ip);
  if (!rec || rec.resetAt < now) attempts.set(req.ip, { count: 1, resetAt: now + 15 * 60 * 1000 });
  else if (++rec.count > 20) return next(new ApiError(429, 'Too many attempts. Please try again in a few minutes.'));
  next();
}

const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', 10);

/**
 * Login is by user type + ID:
 *   student -> Roll Number, faculty -> Faculty ID, lab_staff -> Staff ID  (matched against users.user_code)
 *   admin   -> e-mail or username
 * The account's role must equal the selected user type, so an ID can never be used under another type.
 */
router.post('/login', loginGuard, asyncHandler(async (req, res) => {
  const role = text(req.body.role);
  const loginId = text(req.body.login_id);
  const password = typeof req.body.password === 'string' ? req.body.password : '';
  need(role === 'admin' || ID_LABELS[role], 'Please select a user type.');
  const idLabel = role === 'admin' ? 'email or username' : ID_LABELS[role];
  need(loginId, `Please enter your ${idLabel}.`);
  need(password, 'Please enter your password.');

  const row = role === 'admin'
    ? await db.get("SELECT * FROM users WHERE role = 'admin' AND (email = ? OR username = ?)", [loginId.toLowerCase(), loginId.toLowerCase()])
    : await db.get('SELECT * FROM users WHERE role = ? AND user_code = ?', [role, loginId.toUpperCase()]);
  const ok = await bcrypt.compare(password, row ? row.password_hash : DUMMY_HASH);
  if (!row || !ok) throw new ApiError(401, `Incorrect ${idLabel} or password.`);
  if (!row.is_active) throw new ApiError(403, 'Your account has been deactivated. Please contact the administrator.');

  attempts.delete(req.ip);
  const user = await db.get(`SELECT ${USER_FIELDS} FROM users WHERE id = ?`, [row.id]);
  res.json({ token: signToken(user), user });
}));

// There is no e-mail server in a college mini project, so a reset request is sent to the admin(s),
// who set a new password from User Management.
router.post('/forgot-password', asyncHandler(async (req, res) => {
  const identifier = text(req.body.identifier).toLowerCase();
  need(identifier, 'Please enter your email or ID.');
  const matches = await db.all('SELECT id, name, email, role FROM users WHERE (email = ? OR username = ? OR user_code = ?) AND is_active = 1', [identifier, identifier, identifier.toUpperCase()]);
  for (const user of matches) {
    await notify(db, await adminIds(db), {
      type: 'password_reset',
      title: 'Password reset requested',
      message: `${user.name} (${user.email}, ${user.role}) asked for a password reset on ${nowStamp()}. Set a new password from User Management.`,
    });
  }
  res.json({ message: 'If that account exists, the administrator has been notified and will share a new password with you.' });
}));

router.get('/me', authenticate, (req, res) => res.json({ user: req.user }));

router.put('/profile', authenticate, asyncHandler(async (req, res) => {
  const name = text(req.body.name);
  const phone = text(req.body.phone);
  const department = text(req.body.department);
  need(name.length >= 2 && name.length <= 100, 'Name must be 2-100 characters.');
  need(!phone || /^[0-9+\-\s()]{7,20}$/.test(phone), 'Enter a valid phone number.');
  need(!department || DEPARTMENTS.includes(department) || department === req.user.department, 'Please choose a department from the list.');
  await db.run('UPDATE users SET name = ?, phone = ?, department = ?, updated_at = ? WHERE id = ?', [name, phone || null, department || null, nowStamp(), req.user.id]);
  res.json({ user: await db.get(`SELECT ${USER_FIELDS} FROM users WHERE id = ?`, [req.user.id]) });
}));

router.put('/password', authenticate, asyncHandler(async (req, res) => {
  const { current_password: current, new_password: next } = req.body;
  need(current, 'Enter your current password.');
  need(typeof next === 'string' && next.length >= 8, 'New password must be at least 8 characters.');
  need(/[A-Za-z]/.test(next) && /\d/.test(next), 'New password must contain letters and numbers.');
  const row = await db.get('SELECT password_hash FROM users WHERE id = ?', [req.user.id]);
  if (!(await bcrypt.compare(current, row.password_hash))) throw new ApiError(400, 'Current password is incorrect.');
  await db.run('UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?', [await bcrypt.hash(next, 10), nowStamp(), req.user.id]);
  res.json({ message: 'Password updated successfully.' });
}));

module.exports = router;
