-- SQLite twin of schema.mysql.sql (zero-setup demo mode)

CREATE TABLE IF NOT EXISTS users (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  name          TEXT NOT NULL,
  email         TEXT NOT NULL UNIQUE,
  username      TEXT NOT NULL UNIQUE,
  user_code     TEXT NULL,
  password_hash TEXT NOT NULL,
  role          TEXT NOT NULL CHECK (role IN ('student','faculty','lab_staff','admin')),
  department    TEXT NULL,
  block         TEXT NULL,
  phone         TEXT NULL,
  is_active     INTEGER NOT NULL DEFAULT 1,
  created_at    TEXT NOT NULL,
  updated_at    TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS laboratories (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  name        TEXT NOT NULL UNIQUE,
  block       TEXT NOT NULL,
  location    TEXT NULL,
  capacity    INTEGER NOT NULL CHECK (capacity > 0),
  description TEXT NULL,
  status      TEXT NOT NULL DEFAULT 'available' CHECK (status IN ('available','maintenance')),
  staff_id    INTEGER NULL REFERENCES users(id) ON DELETE SET NULL,
  created_at  TEXT NOT NULL,
  updated_at  TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS equipment (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  lab_id         INTEGER NOT NULL REFERENCES laboratories(id) ON DELETE CASCADE,
  name           TEXT NOT NULL,
  equipment_code TEXT NOT NULL UNIQUE,
  category       TEXT NULL,
  status         TEXT NOT NULL DEFAULT 'working' CHECK (status IN ('working','faulty','under_maintenance')),
  created_at     TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS bookings (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  lab_id        INTEGER NOT NULL REFERENCES laboratories(id) ON DELETE CASCADE,
  faculty_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  booking_date  TEXT NOT NULL,
  start_time    TEXT NOT NULL,
  end_time      TEXT NOT NULL,
  purpose       TEXT NOT NULL,
  subject       TEXT NOT NULL,
  status        TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected','cancelled')),
  admin_remarks TEXT NULL,
  cancel_reason TEXT NULL,
  cancelled_by  INTEGER NULL,
  reviewed_by   INTEGER NULL,
  created_at    TEXT NOT NULL,
  updated_at    TEXT NOT NULL,
  CHECK (start_time < end_time)
);
CREATE INDEX IF NOT EXISTS idx_booking_slot ON bookings (lab_id, booking_date, status);

CREATE TABLE IF NOT EXISTS defects (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  lab_id         INTEGER NOT NULL REFERENCES laboratories(id) ON DELETE CASCADE,
  equipment_id   INTEGER NULL REFERENCES equipment(id) ON DELETE SET NULL,
  equipment_name TEXT NOT NULL,
  equipment_code TEXT NULL,
  description    TEXT NOT NULL,
  category       TEXT NOT NULL CHECK (category IN ('computer','projector','network','electrical','hardware','other')),
  priority       TEXT NOT NULL DEFAULT 'medium' CHECK (priority IN ('low','medium','high','critical')),
  status         TEXT NOT NULL DEFAULT 'reported' CHECK (status IN ('reported','under_maintenance','resolved')),
  reported_by    INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  reported_date  TEXT NOT NULL,
  image_path     TEXT NULL,
  resolved_at    TEXT NULL,
  created_at     TEXT NOT NULL,
  updated_at     TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_defect_lab_status ON defects (lab_id, status);

CREATE TABLE IF NOT EXISTS notifications (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type       TEXT NOT NULL,
  title      TEXT NOT NULL,
  message    TEXT NOT NULL,
  lab_id     INTEGER NULL REFERENCES laboratories(id) ON DELETE SET NULL,
  booking_id INTEGER NULL REFERENCES bookings(id) ON DELETE SET NULL,
  defect_id  INTEGER NULL REFERENCES defects(id) ON DELETE SET NULL,
  meta       TEXT NULL,
  is_read    INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_notif_user ON notifications (user_id, is_read, created_at);

CREATE TABLE IF NOT EXISTS maintenance_records (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  lab_id       INTEGER NOT NULL REFERENCES laboratories(id) ON DELETE CASCADE,
  equipment_id INTEGER NULL REFERENCES equipment(id) ON DELETE SET NULL,
  defect_id    INTEGER NULL REFERENCES defects(id) ON DELETE SET NULL,
  record_type  TEXT NOT NULL CHECK (record_type IN ('lab_maintenance','defect_update')),
  title        TEXT NOT NULL,
  notes        TEXT NULL,
  status       TEXT NULL,
  start_date   TEXT NULL,
  end_date     TEXT NULL,
  performed_by INTEGER NULL REFERENCES users(id) ON DELETE SET NULL,
  created_at   TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_maint_lab ON maintenance_records (lab_id, record_type);

-- Regular (weekly, recurring) lab timetable. Managed by Lab Staff only.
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
