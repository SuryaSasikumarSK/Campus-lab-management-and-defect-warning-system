-- SQLite: upgrade an existing Campus Lab database. (The server also does this automatically on start-up.)
-- Run once:  sqlite3 data/campus_lab.sqlite < migrations/001_timetable_and_user_ids.sqlite.sql
-- No existing data is changed or removed.

ALTER TABLE users ADD COLUMN user_code TEXT NULL;

-- existing students / faculty / lab staff keep working: their username becomes their Roll Number / Faculty ID / Staff ID
UPDATE users SET user_code = UPPER(username) WHERE user_code IS NULL AND role <> 'admin';

CREATE UNIQUE INDEX IF NOT EXISTS uq_users_role_code ON users (role, user_code);

CREATE TABLE IF NOT EXISTS timetable_entries (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  lab_id      INTEGER NOT NULL REFERENCES laboratories(id) ON DELETE CASCADE,
  department  TEXT NOT NULL,
  section     TEXT NOT NULL,
  day_of_week TEXT NOT NULL CHECK (day_of_week IN ('Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday')),
  start_time  TEXT NOT NULL,
  end_time    TEXT NOT NULL,
  subject     TEXT NULL,
  created_by  INTEGER NULL REFERENCES users(id) ON DELETE SET NULL,
  created_at  TEXT NOT NULL,
  updated_at  TEXT NOT NULL,
  CHECK (start_time < end_time)
);
CREATE INDEX IF NOT EXISTS idx_tt_slot ON timetable_entries (lab_id, day_of_week);
CREATE INDEX IF NOT EXISTS idx_tt_class ON timetable_entries (department, section, day_of_week);
