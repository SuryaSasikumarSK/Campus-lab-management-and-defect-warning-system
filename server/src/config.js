const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const env = process.env;

module.exports = {
  port: Number(env.PORT) || 5001,
  jwtSecret: env.JWT_SECRET || 'dev-only-secret-change-me',
  jwtExpires: env.JWT_EXPIRES || '8h',

  // "mysql" (default) or "sqlite" (zero-setup demo mode, needs Node 22.5+)
  dbClient: (env.DB_CLIENT || 'mysql').toLowerCase(),
  mysql: {
    host: env.DB_HOST || 'localhost',
    port: Number(env.DB_PORT) || 3306,
    user: env.DB_USER || 'root',
    password: env.DB_PASSWORD || '',
    database: env.DB_NAME || 'campus_lab',
  },
  sqliteFile: env.SQLITE_FILE || path.join(__dirname, '..', 'data', 'campus_lab.sqlite'),

  seedDemoData: env.SEED_DEMO_DATA !== 'false',
  demoMode: env.DEMO_MODE !== 'false', // shows demo logins on the login page

  // Laboratory working hours and booking rules
  openTime: env.LAB_OPEN_TIME || '08:00',
  closeTime: env.LAB_CLOSE_TIME || '18:00',
  slotMinutes: 30,
  shortNoticeHours: Number(env.SHORT_NOTICE_HOURS) || 24,

  clientDist: path.join(__dirname, '..', '..', 'client', 'dist'),
  uploadDir: path.join(__dirname, '..', 'uploads'),
};
