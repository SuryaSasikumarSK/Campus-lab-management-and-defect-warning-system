const router = require('express').Router();
const db = require('../db');
const { authenticate } = require('../middleware/auth');
const { ApiError, asyncHandler } = require('../utils/http');

router.use(authenticate);

router.get('/', asyncHandler(async (req, res) => {
  const limit = Math.min(Number(req.query.limit) || 50, 200);
  const unreadOnly = req.query.unread === '1';
  const items = await db.all(
    `SELECT n.*, l.name AS lab_name, l.block AS lab_block FROM notifications n
     LEFT JOIN laboratories l ON l.id = n.lab_id
     WHERE n.user_id = ? ${unreadOnly ? 'AND n.is_read = 0' : ''}
     ORDER BY n.created_at DESC, n.id DESC LIMIT ${limit}`, [req.user.id]);
  const unread = (await db.get('SELECT COUNT(*) AS n FROM notifications WHERE user_id = ? AND is_read = 0', [req.user.id])).n;
  res.json({
    unread,
    notifications: items.map((n) => ({ ...n, meta: n.meta ? JSON.parse(n.meta) : null })),
  });
}));

router.get('/unread-count', asyncHandler(async (req, res) => {
  res.json({ unread: (await db.get('SELECT COUNT(*) AS n FROM notifications WHERE user_id = ? AND is_read = 0', [req.user.id])).n });
}));

router.patch('/read-all', asyncHandler(async (req, res) => {
  await db.run('UPDATE notifications SET is_read = 1 WHERE user_id = ?', [req.user.id]);
  res.json({ unread: 0 });
}));

router.patch('/:id/read', asyncHandler(async (req, res) => {
  const { changes } = await db.run('UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?', [Number(req.params.id), req.user.id]);
  if (!changes) {
    const exists = await db.get('SELECT id FROM notifications WHERE id = ? AND user_id = ?', [Number(req.params.id), req.user.id]);
    if (!exists) throw new ApiError(404, 'Notification not found.');
  }
  res.json({ ok: true });
}));

router.delete('/:id', asyncHandler(async (req, res) => {
  await db.run('DELETE FROM notifications WHERE id = ? AND user_id = ?', [Number(req.params.id), req.user.id]);
  res.json({ ok: true });
}));

module.exports = router;
