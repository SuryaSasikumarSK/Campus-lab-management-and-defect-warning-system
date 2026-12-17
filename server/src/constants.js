/**
 * Single source of truth for the fixed lists used by the user form, the profile page and the timetable.
 * The client receives these through GET /api/config, so they are never duplicated in the React code.
 */
const DEPARTMENTS = ['MCA', 'MBA', 'MSC', 'ECE', 'EEE', 'IT', 'CSE'];
const BLOCKS = ['MCA BLOCK', 'S&H BLOCK', 'EEE BLOCK', 'IT BLOCK'];
const SECTIONS = ['A', 'B', 'C', 'D'];
const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

// Login / registration identifier per user type (admins keep signing in with e-mail or username).
const ID_LABELS = { student: 'Roll Number', faculty: 'Faculty ID', lab_staff: 'Staff ID' };

module.exports = { DEPARTMENTS, BLOCKS, SECTIONS, DAYS, ID_LABELS };
