class ApiError extends Error {
  constructor(status, message, details) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

const asyncHandler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

/** Throw a 400 when the condition is false. */
const need = (cond, message) => {
  if (!cond) throw new ApiError(400, message);
};

const text = (v) => (typeof v === 'string' ? v.trim() : '');
const intOrNull = (v) => (v === '' || v === null || v === undefined ? null : Number.isInteger(Number(v)) ? Number(v) : NaN);
const placeholders = (arr) => arr.map(() => '?').join(',');

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

module.exports = { ApiError, asyncHandler, need, text, intOrNull, placeholders, EMAIL_RE };
