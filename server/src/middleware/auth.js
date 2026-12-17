const jwt = require('jsonwebtoken');
const config = require('../config');
const db = require('../db');
const { ApiError, asyncHandler } = require('../utils/http');

const USER_FIELDS = 'id, name, email, username, user_code, role, department, block, phone, is_active, created_at';

/** Verifies the bearer token and loads the current user from the database. */
const authenticate = asyncHandler(async (req, res, next) => {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) throw new ApiError(401, 'Please sign in to continue.');

  let payload;
  try {
    payload = jwt.verify(token, config.jwtSecret);
  } catch {
    throw new ApiError(401, 'Your session has expired. Please sign in again.');
  }
  const user = await db.get(`SELECT ${USER_FIELDS} FROM users WHERE id = ?`, [payload.id]);
  if (!user || !user.is_active) throw new ApiError(401, 'This account is no longer active.');
  req.user = user;
  next();
});

/** Role guard - enforced on the server for every protected route. */
const requireRole = (...roles) => (req, res, next) => {
  if (!req.user || !roles.includes(req.user.role)) {
    return next(new ApiError(403, 'You do not have permission to perform this action.'));
  }
  next();
};

const signToken = (user) => jwt.sign({ id: user.id, role: user.role }, config.jwtSecret, { expiresIn: config.jwtExpires });

module.exports = { authenticate, requireRole, signToken, USER_FIELDS };
