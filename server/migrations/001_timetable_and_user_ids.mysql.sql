-- MySQL: upgrade an existing Campus Lab database. (The server also does this automatically on start-up.)
-- Run once:  mysql -u root -p campus_lab < 001_timetable_and_user_ids.mysql.sql
-- No existing data is changed or removed.

ALTER TABLE users ADD COLUMN user_code VARCHAR(30) NULL AFTER username;

-- existing students / faculty / lab staff keep working: their username becomes their Roll Number / Faculty ID / Staff ID
UPDATE users SET user_code = UPPER(username) WHERE user_code IS NULL AND role <> 'admin';

CREATE UNIQUE INDEX uq_users_role_code ON users (role, user_code);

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
