const fs = require('fs');
const path = require('path');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const multer = require('multer');
const config = require('./config');
const { ApiError } = require('./utils/http');
const { DEPARTMENTS, BLOCKS, SECTIONS, DAYS, ID_LABELS } = require('./constants');

const app = express();
app.disable('x-powered-by');
app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' }, contentSecurityPolicy: false }));
app.use(cors());
app.use(express.json({ limit: '1mb' }));

app.get('/api/health', (req, res) => res.json({ ok: true }));
app.get('/api/config', (req, res) =>
  res.json({
    open_time: config.openTime, close_time: config.closeTime, slot_minutes: config.slotMinutes,
    short_notice_hours: config.shortNoticeHours, demo_mode: config.demoMode,
    departments: DEPARTMENTS, blocks: BLOCKS, sections: SECTIONS, days: DAYS, id_labels: ID_LABELS,
  }));

app.use('/api/auth', require('./routes/auth'));
app.use('/api/users', require('./routes/users'));
app.use('/api/labs', require('./routes/labs'));
app.use('/api', require('./routes/availability'));
app.use('/api/timetable', require('./routes/timetable'));
app.use('/api/bookings', require('./routes/bookings'));
app.use('/api/defects', require('./routes/defects'));
app.use('/api/notifications', require('./routes/notifications'));
app.use('/api/reports', require('./routes/reports'));
app.use('/api/dashboard', require('./routes/dashboard'));

app.use('/uploads', express.static(config.uploadDir, { maxAge: '7d', index: false }));

// In production the built React app is served from the same port.
if (fs.existsSync(path.join(config.clientDist, 'index.html'))) {
  app.use(express.static(config.clientDist));
  app.get(/^\/(?!api|uploads).*/, (req, res) => res.sendFile(path.join(config.clientDist, 'index.html')));
}

app.use('/api', (req, res, next) => next(new ApiError(404, 'Endpoint not found.')));

// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  if (err instanceof multer.MulterError) {
    const message = err.code === 'LIMIT_FILE_SIZE' ? 'The image is too large (max 3 MB).' : err.message;
    return res.status(400).json({ error: message });
  }
  if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Malformed request body.' });
  if (err instanceof ApiError) return res.status(err.status).json({ error: err.message, details: err.details });
  console.error(err);
  res.status(500).json({ error: 'Something went wrong on the server. Please try again.' });
});

module.exports = app;
