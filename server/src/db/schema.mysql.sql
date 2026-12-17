-- Campus Lab Booking and Defect Warning System - MySQL schema
-- (The server runs this automatically on start-up; it is safe to run repeatedly.)

CREATE TABLE IF NOT EXISTS users (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  name          VARCHAR(100) NOT NULL,
  email         VARCHAR(150) NOT NULL UNIQUE,
  username      VARCHAR(50)  NOT NULL UNIQUE,
  user_code     VARCHAR(30)  NULL,
  password_hash VARCHAR(255) NOT NULL,
  role          ENUM('student','faculty','lab_staff','admin') NOT NULL,
  department    VARCHAR(100) NULL,
  block         VARCHAR(50)  NULL,
  phone         VARCHAR(20)  NULL,
  is_active     TINYINT(1)   NOT NULL DEFAULT 1,
  created_at    DATETIME     NOT NULL,
  updated_at    DATETIME     NOT NULL,
  INDEX idx_users_role (role),
  INDEX idx_users_block (block)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS laboratories (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  name        VARCHAR(100) NOT NULL UNIQUE,
  block       VARCHAR(50)  NOT NULL,
  location    VARCHAR(100) NULL,
  capacity    INT          NOT NULL,
  description TEXT         NULL,
  status      ENUM('available','maintenance') NOT NULL DEFAULT 'available',
  staff_id    INT          NULL,
  created_at  DATETIME     NOT NULL,
  updated_at  DATETIME     NOT NULL,
  CONSTRAINT chk_lab_capacity CHECK (capacity > 0),
  CONSTRAINT fk_lab_staff FOREIGN KEY (staff_id) REFERENCES users(id) ON DELETE SET NULL,
  INDEX idx_lab_block (block)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS equipment (
  id             INT AUTO_INCREMENT PRIMARY KEY,
  lab_id         INT          NOT NULL,
  name           VARCHAR(120) NOT NULL,
  equipment_code VARCHAR(50)  NOT NULL UNIQUE,
  category       VARCHAR(50)  NULL,
  status         ENUM('working','faulty','under_maintenance') NOT NULL DEFAULT 'working',
  created_at     DATETIME     NOT NULL,
  CONSTRAINT fk_equipment_lab FOREIGN KEY (lab_id) REFERENCES laboratories(id) ON DELETE CASCADE,
  INDEX idx_equipment_lab (lab_id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS bookings (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  lab_id        INT          NOT NULL,
  faculty_id    INT          NOT NULL,
  booking_date  DATE         NOT NULL,
  start_time    VARCHAR(5)   NOT NULL,
  end_time      VARCHAR(5)   NOT NULL,
  purpose       VARCHAR(255) NOT NULL,
  subject       VARCHAR(120) NOT NULL,
  status        ENUM('pending','approved','rejected','cancelled') NOT NULL DEFAULT 'pending',
  admin_remarks VARCHAR(255) NULL,
  cancel_reason VARCHAR(255) NULL,
  cancelled_by  INT          NULL,
  reviewed_by   INT          NULL,
  created_at    DATETIME     NOT NULL,
  updated_at    DATETIME     NOT NULL,
  CONSTRAINT chk_booking_time CHECK (start_time < end_time),
  CONSTRAINT fk_booking_lab FOREIGN KEY (lab_id) REFERENCES laboratories(id) ON DELETE CASCADE,
  CONSTRAINT fk_booking_faculty FOREIGN KEY (faculty_id) REFERENCES users(id) ON DELETE RESTRICT,
  INDEX idx_booking_slot (lab_id, booking_date, status),
  INDEX idx_booking_faculty (faculty_id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS defects (
  id             INT AUTO_INCREMENT PRIMARY KEY,
  lab_id         INT          NOT NULL,
  equipment_id   INT          NULL,
  equipment_name VARCHAR(120) NOT NULL,
  equipment_code VARCHAR(50)  NULL,
  description    TEXT         NOT NULL,
  category       ENUM('computer','projector','network','electrical','hardware','other') NOT NULL,
  priority       ENUM('low','medium','high','critical') NOT NULL DEFAULT 'medium',
  status         ENUM('reported','under_maintenance','resolved') NOT NULL DEFAULT 'reported',
  reported_by    INT          NOT NULL,
  reported_date  DATE         NOT NULL,
  image_path     VARCHAR(255) NULL,
  resolved_at    DATETIME     NULL,
  created_at     DATETIME     NOT NULL,
  updated_at     DATETIME     NOT NULL,
  CONSTRAINT fk_defect_lab FOREIGN KEY (lab_id) REFERENCES laboratories(id) ON DELETE CASCADE,
  CONSTRAINT fk_defect_equipment FOREIGN KEY (equipment_id) REFERENCES equipment(id) ON DELETE SET NULL,
  CONSTRAINT fk_defect_reporter FOREIGN KEY (reported_by) REFERENCES users(id) ON DELETE RESTRICT,
  INDEX idx_defect_lab_status (lab_id, status)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS notifications (
  id         INT AUTO_INCREMENT PRIMARY KEY,
  user_id    INT          NOT NULL,
  type       VARCHAR(40)  NOT NULL,
  title      VARCHAR(150) NOT NULL,
  message    TEXT         NOT NULL,
  lab_id     INT          NULL,
  booking_id INT          NULL,
  defect_id  INT          NULL,
  meta       TEXT         NULL,
  is_read    TINYINT(1)   NOT NULL DEFAULT 0,
  created_at DATETIME     NOT NULL,
  CONSTRAINT fk_notif_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_notif_lab FOREIGN KEY (lab_id) REFERENCES laboratories(id) ON DELETE SET NULL,
  CONSTRAINT fk_notif_booking FOREIGN KEY (booking_id) REFERENCES bookings(id) ON DELETE SET NULL,
  CONSTRAINT fk_notif_defect FOREIGN KEY (defect_id) REFERENCES defects(id) ON DELETE SET NULL,
  INDEX idx_notif_user (user_id, is_read, created_at)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS maintenance_records (
  id           INT AUTO_INCREMENT PRIMARY KEY,
  lab_id       INT          NOT NULL,
  equipment_id INT          NULL,
  defect_id    INT          NULL,
  record_type  ENUM('lab_maintenance','defect_update') NOT NULL,
  title        VARCHAR(150) NOT NULL,
  notes        TEXT         NULL,
  status       VARCHAR(30)  NULL,
  start_date   DATE         NULL,
  end_date     DATE         NULL,
  performed_by INT          NULL,
  created_at   DATETIME     NOT NULL,
  CONSTRAINT fk_maint_lab FOREIGN KEY (lab_id) REFERENCES laboratories(id) ON DELETE CASCADE,
  CONSTRAINT fk_maint_equipment FOREIGN KEY (equipment_id) REFERENCES equipment(id) ON DELETE SET NULL,
  CONSTRAINT fk_maint_defect FOREIGN KEY (defect_id) REFERENCES defects(id) ON DELETE SET NULL,
  CONSTRAINT fk_maint_user FOREIGN KEY (performed_by) REFERENCES users(id) ON DELETE SET NULL,
  INDEX idx_maint_lab (lab_id, record_type)
) ENGINE=InnoDB;

-- Regular (weekly, recurring) lab timetable. Managed by Lab Staff only.
CREATE TABLE IF NOT EXISTS timetable_entries (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  lab_id      INT          NOT NULL,
  department  VARCHAR(20)  NOT NULL,
  section     VARCHAR(10)  NOT NULL,
  day_of_week ENUM('Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday') NOT NULL,
  start_time  VARCHAR(5)   NOT NULL,
  end_time    VARCHAR(5)   NOT NULL,
  subject     VARCHAR(120) NULL,
  created_by  INT          NULL,
  created_at  DATETIME     NOT NULL,
  updated_at  DATETIME     NOT NULL,
  CONSTRAINT chk_tt_time CHECK (start_time < end_time),
  CONSTRAINT fk_tt_lab FOREIGN KEY (lab_id) REFERENCES laboratories(id) ON DELETE CASCADE,
  CONSTRAINT fk_tt_user FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL,
  INDEX idx_tt_slot (lab_id, day_of_week),
  INDEX idx_tt_class (department, section, day_of_week)
) ENGINE=InnoDB;
