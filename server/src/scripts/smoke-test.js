/**
 * End-to-end API check: role permissions, conflict prevention, notifications, defects, reports.
 *   npm test        (uses a temporary SQLite database, your real data is never touched)
 */
const os = require('os');
const path = require('path');
const fs = require('fs');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'lab-test-'));
process.env.DB_CLIENT = 'sqlite';
process.env.SQLITE_FILE = path.join(tmp, 'test.sqlite');
process.env.SHORT_NOTICE_HOURS = '48';
process.env.JWT_SECRET = 'test-secret';

const db = require('../db');
const app = require('../app');
const { seed } = require('../db/seed');
const { today, addDays } = require('../utils/time');

let base;
let passed = 0;
let failed = 0;
const tokens = {};

async function call(method, url, { token, body, form } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  let payload;
  if (form) payload = form;
  else if (body) { headers['Content-Type'] = 'application/json'; payload = JSON.stringify(body); }
  const res = await fetch(base + url, { method, headers, body: payload });
  let data = null;
  try { data = await res.json(); } catch { /* empty */ }
  return { status: res.status, data };
}

function check(name, cond, extra = '') {
  if (cond) { passed++; console.log(`  ok   ${name}`); } else { failed++; console.log(`  FAIL ${name} ${extra}`); }
}
const section = (t) => console.log(`\n${t}`);

async function login(role, loginId, password) {
  return call('POST', '/api/auth/login', { body: { role, login_id: loginId, password } });
}

(async () => {
  await db.init();
  await seed(db);
  const server = app.listen(0);
  base = `http://localhost:${server.address().port}`;

  section('Authentication');
  let r = await login('admin', 'admin@college.edu', 'wrong');
  check('wrong password is rejected (401)', r.status === 401);
  r = await login('student', '', '');
  check('empty credentials give a validation error (400)', r.status === 400);
  r = await login('', 'FAC001', 'Faculty@123');
  check('missing user type gives a validation error (400)', r.status === 400);
  for (const [key, role, id, pw] of [
    ['admin', 'admin', 'admin@college.edu', 'Admin@123'], ['faculty', 'faculty', 'FAC001', 'Faculty@123'], ['faculty2', 'faculty', 'fac002', 'Faculty@123'],
    ['faculty3', 'faculty', 'FAC003', 'Faculty@123'], ['staff', 'lab_staff', 'STF001', 'Staff@123'], ['staff2', 'lab_staff', 'STF002', 'Staff@123'], ['student', 'student', '24MCA001', 'Student@123'],
  ]) {
    r = await login(role, id, pw);
    check(`login works for ${key} (${role} ID)`, r.status === 200 && r.data.token);
    tokens[key] = r.data.token;
  }
  check('admin can still sign in with username', (await login('admin', 'admin', 'Admin@123')).status === 200);
  check('student ID cannot sign in as faculty (401)', (await login('faculty', '24MCA001', 'Student@123')).status === 401);
  check('faculty ID cannot sign in as student (401)', (await login('student', 'FAC001', 'Faculty@123')).status === 401);
  check('username no longer works for non-admin login (401)', (await login('faculty', 'priya', 'Faculty@123')).status === 401);
  check('admin account cannot sign in through the staff tab (401)', (await login('lab_staff', 'admin', 'Admin@123')).status === 401);
  check('protected route without token -> 401', (await call('GET', '/api/labs')).status === 401);

  section('Student is strictly read-only');
  const s = tokens.student;
  check('can list labs', (await call('GET', '/api/labs', { token: s })).status === 200);
  const labsRes = await call('GET', '/api/labs?q=MCA%20BLOCK', { token: s });
  check('can search labs by block', labsRes.data.labs.length === 3, JSON.stringify(labsRes.data.labs?.length));
  const av = await call('GET', `/api/availability?date=${addDays(today(), 1)}`, { token: s });
  check('can view availability', av.status === 200 && av.data.labs.length === 8);
  check('availability hides faculty names from students', av.data.labs.every((l) => l.bookings.every((b) => !('faculty_name' in b))));
  check('can view warnings', (await call('GET', '/api/defects/warnings', { token: s })).data.defects.length >= 3);
  const labs = labsRes.data.labs;
  const labA1 = (await call('GET', '/api/labs', { token: s })).data.labs.find((l) => l.name === 'Computer Lab 1');
  check('cannot book (403)', (await call('POST', '/api/bookings', { token: s, body: { lab_id: labA1.id, booking_date: addDays(today(), 9), start_time: '09:00', end_time: '10:00', purpose: 'Student test', subject: 'Testing' } })).status === 403);
  check('cannot list bookings (403)', (await call('GET', '/api/bookings', { token: s })).status === 403);
  check('cannot cancel a booking (403)', (await call('PATCH', '/api/bookings/1/cancel', { token: s, body: {} })).status === 403);
  check('cannot report defects (403)', (await call('POST', '/api/defects', { token: s, body: { lab_id: labA1.id } })).status === 403);
  check('cannot view defect management (403)', (await call('GET', '/api/defects', { token: s })).status === 403);
  check('cannot edit labs (403)', (await call('PUT', `/api/labs/${labA1.id}`, { token: s, body: { name: 'Hacked' } })).status === 403);
  check('cannot change lab status (403)', (await call('PATCH', `/api/labs/${labA1.id}/status`, { token: s, body: { status: 'maintenance' } })).status === 403);
  check('cannot open user management (403)', (await call('GET', '/api/users', { token: s })).status === 403);
  check('cannot open reports (403)', (await call('GET', '/api/reports', { token: s })).status === 403);
  const sDash = await call('GET', '/api/dashboard', { token: s });
  check('student dashboard loads', sDash.status === 200 && sDash.data.role === 'student');

  section('Faculty booking + conflict prevention');
  const f = tokens.faculty;
  const day = addDays(today(), 9);
  const slot = { lab_id: labA1.id, booking_date: day, start_time: '10:00', end_time: '12:00', purpose: 'Unit test practical', subject: 'Testing' };
  r = await call('POST', '/api/bookings', { token: f, body: slot });
  check('faculty can submit a booking (201, pending)', r.status === 201 && r.data.booking.status === 'pending', JSON.stringify(r.data));
  const bk1 = r.data.booking;
  r = await call('POST', '/api/bookings', { token: tokens.faculty2, body: slot });
  check('identical slot by another faculty -> 409', r.status === 409);
  r = await call('POST', '/api/bookings', { token: tokens.faculty2, body: { ...slot, start_time: '11:00', end_time: '13:00' } });
  check('overlapping slot -> 409', r.status === 409);
  r = await call('POST', '/api/bookings', { token: tokens.faculty2, body: { ...slot, start_time: '12:00', end_time: '13:00' } });
  check('back-to-back slot is allowed', r.status === 201);
  r = await call('POST', '/api/bookings', { token: f, body: { ...slot, booking_date: addDays(today(), -1) } });
  check('past date rejected (400)', r.status === 400);
  r = await call('POST', '/api/bookings', { token: f, body: { ...slot, start_time: '07:00', end_time: '09:00', booking_date: addDays(today(), 10) } });
  check('outside lab hours rejected (400)', r.status === 400);
  r = await call('POST', '/api/bookings', { token: f, body: { ...slot, start_time: '12:00', end_time: '11:00', booking_date: addDays(today(), 10) } });
  check('end before start rejected (400)', r.status === 400);
  r = await call('POST', '/api/bookings', { token: f, body: { ...slot, purpose: '', booking_date: addDays(today(), 10) } });
  check('missing purpose rejected (400)', r.status === 400);
  const proj = (await call('GET', '/api/labs?q=Project', { token: f })).data.labs[0];
  r = await call('POST', '/api/bookings', { token: f, body: { ...slot, lab_id: proj.id, booking_date: addDays(today(), 3) } });
  check('lab under maintenance cannot be booked (409)', r.status === 409 && /maintenance/i.test(r.data.error));
  r = await call('GET', `/api/bookings/check?lab_id=${labA1.id}&date=${day}&start=10:00&end=11:00`, { token: f });
  check('pre-submit check reports the clash and defect warnings', r.data.can_book === false && r.data.warnings.length >= 1);
  check('faculty cannot approve their own booking (403)', (await call('PATCH', `/api/bookings/${bk1.id}/approve`, { token: f })).status === 403);
  check('faculty cannot open admin defect/user pages (403)', (await call('GET', '/api/users', { token: f })).status === 403);

  section('Admin approval + calendar updates');
  const a = tokens.admin;
  let cal = await call('GET', `/api/calendar?lab_id=${labA1.id}&from=${day}&to=${day}`, { token: f });
  check('calendar shows the pending request (orange)', cal.data.events.some((e) => e.type === 'pending' && e.start === '10:00'));
  r = await call('PATCH', `/api/bookings/${bk1.id}/approve`, { token: a });
  check('admin approves booking', r.status === 200 && r.data.booking.status === 'approved');
  cal = await call('GET', `/api/calendar?lab_id=${labA1.id}&from=${day}&to=${day}`, { token: f });
  check('calendar now shows it as booked (blue)', cal.data.events.some((e) => e.type === 'booked' && e.start === '10:00'));
  check('calendar still shows free slots (green) around it', cal.data.events.filter((e) => e.type === 'available').length === 2);
  r = await call('GET', '/api/notifications', { token: f });
  check('faculty received an approval notification', r.data.notifications.some((n) => n.type === 'booking_approved'));
  r = await call('PATCH', `/api/bookings/${bk1.id}/approve`, { token: a });
  check('approving twice -> 409', r.status === 409);

  const bk2 = (await call('POST', '/api/bookings', { token: f, body: { ...slot, booking_date: addDays(today(), 11) } })).data.booking;
  r = await call('PATCH', `/api/bookings/${bk2.id}/reject`, { token: a, body: {} });
  check('rejection requires a reason (400)', r.status === 400);
  r = await call('PATCH', `/api/bookings/${bk2.id}/reject`, { token: a, body: { remarks: 'Not available that day' } });
  check('admin rejects with reason', r.status === 200 && r.data.booking.status === 'rejected');
  r = await call('GET', '/api/notifications', { token: f });
  check('faculty received a rejection notification', r.data.notifications.some((n) => n.type === 'booking_rejected' && /Not available/.test(n.message)));
  r = await call('POST', '/api/bookings', { token: tokens.faculty2, body: { ...slot, booking_date: addDays(today(), 11) } });
  check('slot is free again after rejection', r.status === 201);

  section('Cancellation + short-notice alert to the same block');
  // priya (Block A) books tomorrow in Computer Lab 2, admin approves, priya cancels -> arun (Block A) is alerted, kavitha (Block B) is not
  const labA2 = (await call('GET', '/api/labs', { token: f })).data.labs.find((l) => l.name === 'Computer Lab 2');
  const tomorrow = addDays(today(), 1);
  r = await call('POST', '/api/bookings', { token: f, body: { lab_id: labA2.id, booking_date: tomorrow, start_time: '14:00', end_time: '16:00', purpose: 'Short notice test', subject: 'Testing' } });
  check('tomorrow booking created', r.status === 201, JSON.stringify(r.data));
  const bk3 = r.data.booking;
  await call('PATCH', `/api/bookings/${bk3.id}/approve`, { token: a });
  const before = (await call('GET', '/api/notifications', { token: tokens.faculty2 })).data.notifications.length;
  const beforeB = (await call('GET', '/api/notifications', { token: tokens.faculty3 })).data.notifications.length;
  check('another faculty cannot cancel my booking (403)', (await call('PATCH', `/api/bookings/${bk3.id}/cancel`, { token: tokens.faculty2, body: {} })).status === 403);
  r = await call('PATCH', `/api/bookings/${bk3.id}/cancel`, { token: f, body: { reason: 'Class postponed' } });
  check('faculty cancels own booking', r.status === 200 && r.data.booking.status === 'cancelled');
  const afterNotes = (await call('GET', '/api/notifications', { token: tokens.faculty2 })).data.notifications;
  const alert = afterNotes.find((n) => n.type === 'slot_available' && n.meta && n.meta.available_date === tomorrow && n.meta.available_from === '14:00');
  check('Block A colleague gets the slot-available alert', afterNotes.length === before + 1 && !!alert);
  check('alert includes lab, block, date, time and cancellation info', alert && alert.meta.lab_name === 'Computer Lab 2' && alert.meta.block === 'MCA BLOCK' && alert.meta.available_to === '16:00' && alert.meta.cancellation);
  check('faculty in another block is NOT alerted', (await call('GET', '/api/notifications', { token: tokens.faculty3 })).data.notifications.length === beforeB);
  check('canceller got a confirmation', (await call('GET', '/api/notifications', { token: f })).data.notifications.some((n) => n.type === 'booking_cancelled' && n.booking_id === bk3.id));
  check('cancelling again -> 409', (await call('PATCH', `/api/bookings/${bk3.id}/cancel`, { token: f, body: {} })).status === 409);
  r = await call('POST', '/api/bookings', { token: tokens.faculty2, body: { lab_id: labA2.id, booking_date: tomorrow, start_time: '14:00', end_time: '16:00', purpose: 'Taking the freed slot', subject: 'DBMS' } });
  check('freed slot can be booked by someone else', r.status === 201);
  // long notice cancellation: no alert
  const far = addDays(today(), 12);
  const bk4 = (await call('POST', '/api/bookings', { token: f, body: { lab_id: labA2.id, booking_date: far, start_time: '09:00', end_time: '10:00', purpose: 'Long notice test', subject: 'Testing' } })).data.booking;
  const n1 = (await call('GET', '/api/notifications', { token: tokens.faculty2 })).data.notifications.length;
  await call('PATCH', `/api/bookings/${bk4.id}/cancel`, { token: f, body: {} });
  check('long-notice cancellation does not alert colleagues', (await call('GET', '/api/notifications', { token: tokens.faculty2 })).data.notifications.length === n1);

  section('Booking lists + history');
  r = await call('GET', '/api/bookings?tab=upcoming', { token: f });
  check('faculty sees only own upcoming bookings', r.data.bookings.length > 0 && r.data.bookings.every((b) => b.faculty_name === 'Dr. Priya Raman'));
  r = await call('GET', '/api/bookings?tab=history', { token: f });
  check('booking history includes past and cancelled', r.data.bookings.some((b) => b.status === 'cancelled') && r.data.bookings.length > 5);
  r = await call('GET', `/api/bookings?status=pending&lab_id=${labA2.id}`, { token: a });
  check('admin can filter all bookings', r.status === 200 && r.data.bookings.every((b) => b.status === 'pending' && b.lab_id === labA2.id));
  const adminCancel = await call('PATCH', `/api/bookings/${(await call('POST', '/api/bookings', { token: tokens.faculty3, body: { lab_id: labA1.id, booking_date: addDays(today(), 14), start_time: '09:00', end_time: '10:00', purpose: 'Admin cancel test', subject: 'Physics' } })).data.booking.id}/cancel`, { token: a, body: {} });
  check('admin cancellation requires a reason (400)', adminCancel.status === 400);

  section('Lab staff: defects, maintenance, assigned labs');
  const st = tokens.staff;
  const defectForm = (over = {}) => {
    const fd = new FormData();
    Object.entries({ lab_id: labA1.id, equipment_name: 'Desktop Computer', equipment_code: 'CL1-PC-001', description: 'Monitor flickers and shuts down randomly', category: 'computer', priority: 'high', reported_date: today(), ...over })
      .forEach(([k, v]) => fd.append(k, v));
    return fd;
  };
  r = await call('POST', '/api/defects', { token: st, form: defectForm({ description: 'short' }) });
  check('defect form validates description (400)', r.status === 400);
  r = await call('POST', '/api/defects', { token: st, form: defectForm({ lab_id: proj.id }) });
  check('staff cannot report for a lab not assigned to them (403)', r.status === 403);
  r = await call('POST', '/api/defects', { token: st, form: defectForm() });
  check('staff reports a defect (201)', r.status === 201 && r.data.defect.status === 'reported', JSON.stringify(r.data));
  const defect = r.data.defect;
  r = await call('POST', '/api/defects', { token: st, form: (() => { const fd = defectForm({ equipment_code: 'CL1-PC-002' }); fd.append('image', new Blob(['notanimage'], { type: 'text/plain' }), 'x.txt'); return fd; })() });
  check('non-image upload rejected (400)', r.status === 400);
  r = await call('POST', '/api/defects', { token: st, form: (() => { const fd = defectForm({ equipment_code: 'CL1-PC-002' }); fd.append('image', new Blob([Buffer.from('89504e470d0a1a0a', 'hex')], { type: 'image/png' }), 'x.png'); return fd; })() });
  check('image upload accepted', r.status === 201 && /^\/uploads\//.test(r.data.defect.image_path));
  check('admin notified of the new defect', (await call('GET', '/api/notifications', { token: a })).data.notifications.some((n) => n.type === 'defect_reported' && n.defect_id === defect.id));
  check('faculty with upcoming booking got a high-priority warning', (await call('GET', '/api/notifications', { token: f })).data.notifications.some((n) => n.type === 'maintenance_warning'));
  r = await call('PATCH', `/api/defects/${defect.id}`, { token: st, body: { status: 'under_maintenance', note: 'Ordered new monitor' } });
  check('staff updates status + note', r.status === 200 && r.data.defect.status === 'under_maintenance');
  r = await call('GET', `/api/defects/${defect.id}`, { token: st });
  check('defect history records both entries', r.data.history.length === 2 && r.data.history[0].notes === 'Ordered new monitor');
  check('equipment marked under maintenance', (await call('GET', `/api/labs/${labA1.id}`, { token: st })).data.equipment.find((e) => e.equipment_code === 'CL1-PC-001').status === 'under_maintenance');
  check('admin notified of the status change', (await call('GET', '/api/notifications', { token: a })).data.notifications.some((n) => n.type === 'defect_updated' && n.defect_id === defect.id));
  r = await call('PATCH', `/api/defects/${defect.id}`, { token: tokens.staff2, body: { status: 'resolved' } });
  check('another lab staff cannot update it (403)', r.status === 403);
  r = await call('PATCH', `/api/defects/${defect.id}`, { token: st, body: { status: 'resolved', note: 'Monitor replaced' } });
  check('staff resolves defect', r.status === 200 && r.data.defect.status === 'resolved' && r.data.defect.resolved_at);
  r = await call('GET', '/api/defects?view=active', { token: st });
  check('staff only sees defects from assigned labs', r.data.defects.every((d) => ['MCA BLOCK'].includes(d.lab_block)));
  r = await call('GET', '/api/defects', { token: a });
  check('admin sees all defects', r.data.defects.length > r.data.defects.filter((d) => d.lab_block === 'MCA BLOCK').length);
  r = await call('PATCH', `/api/defects/${defect.id}`, { token: a, body: { note: 'Verified by HOD' } });
  check('admin can add a review note', r.status === 200);

  r = await call('PATCH', `/api/labs/${labA2.id}/status`, { token: st, body: { status: 'maintenance', note: 'Rewiring' } });
  check('staff puts an assigned lab under maintenance', r.status === 200 && r.data.lab.current_status === 'maintenance');
  r = await call('POST', '/api/bookings', { token: f, body: { lab_id: labA2.id, booking_date: addDays(today(), 20), start_time: '09:00', end_time: '10:00', purpose: 'Should be blocked', subject: 'Testing' } });
  check('booking blocked while lab is under maintenance (409)', r.status === 409);
  check('faculty warned about maintenance', (await call('GET', '/api/notifications', { token: tokens.faculty2 })).data.notifications.some((n) => n.type === 'maintenance_warning' && /Computer Lab 2/.test(n.title)));
  cal = await call('GET', `/api/calendar?lab_id=${labA2.id}&from=${addDays(today(), 20)}&to=${addDays(today(), 20)}`, { token: f });
  check('calendar shows maintenance (red) and no free slots', cal.data.events.some((e) => e.type === 'maintenance') && !cal.data.events.some((e) => e.type === 'available'));
  r = await call('PATCH', `/api/labs/${labA2.id}/status`, { token: tokens.staff2, body: { status: 'available' } });
  check('other staff cannot change this lab (403)', r.status === 403);
  r = await call('PATCH', `/api/labs/${labA2.id}/status`, { token: st, body: { status: 'available' } });
  check('lab returns to service', r.status === 200 && r.data.lab.current_status !== 'maintenance');
  check('Block A faculty told the lab is available again', (await call('GET', '/api/notifications', { token: tokens.faculty2 })).data.notifications.some((n) => n.type === 'lab_available'));
  r = await call('POST', '/api/bookings', { token: f, body: { lab_id: labA2.id, booking_date: addDays(today(), 20), start_time: '09:00', end_time: '10:00', purpose: 'Booking after maintenance', subject: 'Testing' } });
  check('booking works again after maintenance', r.status === 201);
  const sdash = await call('GET', '/api/dashboard', { token: st });
  check('staff dashboard has assigned labs and defect stats', sdash.data.stats.assigned_labs === 3 && sdash.data.stats.active_defects >= 2);

  section('Admin: users, labs, equipment, reports');
  r = await call('POST', '/api/users', { token: a, body: { name: 'New Faculty', email: 'new@college.edu', username: 'newfac', role: 'faculty', password: 'weak', user_code: 'FAC900', department: 'IT', block: 'IT BLOCK' } });
  check('weak password rejected (400)', r.status === 400);
  r = await call('POST', '/api/users', { token: a, body: { name: 'New Faculty', email: 'new@college.edu', username: 'newfac', role: 'faculty', password: 'Newpass123', user_code: 'FAC900', department: 'IT', block: 'IT BLOCK' } });
  check('admin creates a user', r.status === 201);
  const newUser = r.data.user;
  r = await call('POST', '/api/users', { token: a, body: { name: 'Dup', email: 'new@college.edu', username: 'dup1', role: 'student', password: 'Newpass123', user_code: '24DUP001', department: 'MCA' } });
  check('duplicate email -> 409', r.status === 409);
  check('new user can sign in with the Faculty ID', (await login('faculty', 'FAC900', 'Newpass123')).status === 200);
  r = await call('PUT', `/api/users/${newUser.id}`, { token: a, body: { ...newUser, role: 'lab_staff', user_code: 'STF900', password: '' } });
  check('admin changes role', r.status === 200 && r.data.user.role === 'lab_staff');
  r = await call('PATCH', `/api/users/${newUser.id}/active`, { token: a, body: { is_active: false } });
  check('admin deactivates user', r.status === 200 && r.data.user.is_active === 0);
  check('deactivated user cannot sign in (403)', (await login('lab_staff', 'STF900', 'Newpass123')).status === 403);
  check('admin cannot deactivate self', (await call('PATCH', '/api/users/1/active', { token: a, body: { is_active: false } })).status === 400);
  check('user with bookings cannot be deleted', (await call('DELETE', '/api/users/2', { token: a })).status === 409);
  check('user without records can be deleted', (await call('DELETE', `/api/users/${newUser.id}`, { token: a })).status === 200);
  r = await call('GET', '/api/users?role=faculty&q=priya', { token: a });
  check('user search + role filter works', r.data.users.length === 1);

  r = await call('POST', '/api/labs', { token: a, body: { name: 'AI Lab', block: 'Block D', capacity: 35, location: 'Ground Floor', description: 'GPU workstations' } });
  check('admin adds a lab', r.status === 201);
  const ai = r.data.lab;
  check('invalid capacity rejected', (await call('POST', '/api/labs', { token: a, body: { name: 'Bad', block: 'X', capacity: 0 } })).status === 400);
  check('duplicate lab name -> 409', (await call('POST', '/api/labs', { token: a, body: { name: 'AI Lab', block: 'Block D', capacity: 10 } })).status === 409);
  r = await call('POST', `/api/labs/${ai.id}/equipment`, { token: a, body: { name: 'GPU Server', equipment_code: 'ai-gpu-01', category: 'Computer' } });
  check('admin adds equipment', r.status === 201 && r.data.equipment.equipment_code === 'AI-GPU-01');
  r = await call('PUT', `/api/labs/${ai.id}`, { token: a, body: { ...ai, capacity: 40, status: 'maintenance' } });
  check('admin edits lab capacity and status', r.status === 200 && r.data.lab.capacity === 40 && r.data.lab.status === 'maintenance');
  check('lab with upcoming bookings cannot be deleted', (await call('DELETE', `/api/labs/${labA1.id}`, { token: a })).status === 409);
  check('empty lab can be deleted', (await call('DELETE', `/api/labs/${ai.id}`, { token: a })).status === 200);

  for (const period of ['weekly', 'monthly']) {
    r = await call('GET', `/api/reports?period=${period}`, { token: a });
    check(`${period} report loads with utilization, defects and history`, r.status === 200 && r.data.utilization.length === 8 && r.data.maintenance.length > 0 && r.data.bookings.series.length > 0, JSON.stringify(r.data).slice(0, 200));
  }
  r = await call('GET', '/api/dashboard', { token: a });
  check('admin dashboard has totals', r.data.stats.total_users >= 9 && r.data.stats.total_labs === 8 && r.data.stats.pending_approvals >= 1);
  r = await call('GET', '/api/dashboard', { token: f });
  check('faculty dashboard has bookings + notifications', r.data.stats.my_active_bookings >= 1 && r.data.notifications.length > 0);


  section('Admin: user ID fields, department / block dropdown values');
  const nu = { name: 'Id Test', password: 'Newpass123', department: 'CSE', block: 'IT BLOCK' };
  r = await call('POST', '/api/users', { token: a, body: { ...nu, email: 'id1@college.edu', role: 'student', department: 'CSE', user_code: '' } });
  check('student needs a Roll Number (400)', r.status === 400 && /Roll Number/.test(r.data.error));
  r = await call('POST', '/api/users', { token: a, body: { ...nu, email: 'id2@college.edu', role: 'faculty', user_code: '' } });
  check('faculty needs a Faculty ID (400)', r.status === 400 && /Faculty ID/.test(r.data.error));
  r = await call('POST', '/api/users', { token: a, body: { ...nu, email: 'id3@college.edu', role: 'lab_staff', user_code: '' } });
  check('lab staff needs a Staff ID (400)', r.status === 400 && /Staff ID/.test(r.data.error));
  r = await call('POST', '/api/users', { token: a, body: { ...nu, email: 'id4@college.edu', role: 'student', user_code: '24cse007', department: 'Computer Science' } });
  check('department outside the dropdown list rejected (400)', r.status === 400 && /department/i.test(r.data.error));
  r = await call('POST', '/api/users', { token: a, body: { ...nu, email: 'id5@college.edu', role: 'faculty', user_code: 'FAC777', block: 'Block A' } });
  check('block outside the dropdown list rejected (400)', r.status === 400 && /block/i.test(r.data.error));
  r = await call('POST', '/api/users', { token: a, body: { ...nu, email: 'id6@college.edu', role: 'faculty', user_code: 'FAC778', block: '' } });
  check('faculty must have a block (400)', r.status === 400);
  r = await call('POST', '/api/users', { token: a, body: { ...nu, email: 'id7@college.edu', role: 'student', user_code: '24cse007', block: '' } });
  check('student created with Roll Number, saved upper-case, username defaults to it', r.status === 201 && r.data.user.user_code === '24CSE007' && r.data.user.username === '24cse007' && r.data.user.department === 'CSE', JSON.stringify(r.data));
  check('new student signs in with Roll Number (any case)', (await login('student', '24cse007', 'Newpass123')).status === 200);
  r = await call('POST', '/api/users', { token: a, body: { ...nu, email: 'id8@college.edu', username: 'other1', role: 'student', user_code: '24CSE007' } });
  check('duplicate Roll Number -> 409', r.status === 409);
  r = await call('POST', '/api/users', { token: a, body: { ...nu, email: 'id9@college.edu', role: 'faculty', user_code: '24CSE007' } });
  check('same code under another user type is allowed', r.status === 201);
  for (const [dept, blk] of [['MCA', 'MCA BLOCK'], ['MBA', 'S&H BLOCK'], ['MSC', 'EEE BLOCK'], ['ECE', 'IT BLOCK'], ['EEE', 'MCA BLOCK'], ['IT', 'IT BLOCK'], ['CSE', 'S&H BLOCK']]) {
    r = await call('POST', '/api/users', { token: a, body: { ...nu, email: `d-${dept}@college.edu`, role: 'faculty', user_code: `FD-${dept}`, department: dept, block: blk } });
    if (r.status !== 201) check(`department ${dept} / ${blk} accepted`, false, JSON.stringify(r.data));
  }
  r = await call('GET', '/api/users?q=FD-MBA', { token: a });
  check('all 7 departments and 4 blocks save correctly; users searchable by ID', r.data.users.length === 1 && r.data.users[0].department === 'MBA' && r.data.users[0].block === 'S&H BLOCK');
  r = await call('GET', '/api/config');
  check('config exposes the dropdown lists', r.data.departments.length === 7 && r.data.blocks.length === 4 && r.data.blocks.includes('S&H BLOCK'));
  check('non-admins cannot create users (403)', (await call('POST', '/api/users', { token: tokens.staff, body: { ...nu, email: 'x@college.edu', role: 'student', user_code: 'X12345' } })).status === 403);

  section('Lab timetable: permissions');
  const tlab = (await call('GET', '/api/labs', { token: a })).data.labs.find((l) => l.name === 'Computer Lab 1');
  const monday = (() => { let d = addDays(today(), 30); while (new Date(`${d}T00:00:00`).getDay() !== 1) d = addDays(d, 1); return d; })();
  const entry = { lab_id: tlab.id, department: 'MCA', section: 'A', day_of_week: 'Monday', start_time: '13:25', end_time: '15:05', subject: 'Python' };
  for (const [who, key] of [['student', 'student'], ['faculty', 'faculty'], ['admin', 'admin']]) {
    check(`${who} cannot create a timetable entry (403)`, (await call('POST', '/api/timetable', { token: tokens[key], body: entry })).status === 403);
  }
  check('unauthenticated cannot create (401)', (await call('POST', '/api/timetable', { body: entry })).status === 401);
  r = await call('POST', '/api/timetable', { token: tokens.staff, body: entry });
  check('lab staff saves the MCA A / CC1-style Monday 13:25-15:05 entry (201)', r.status === 201 && r.data.entry.start_time === '13:25', JSON.stringify(r.data));
  const tt1 = r.data.entry;
  for (const key of ['student', 'faculty', 'admin']) {
    check(`${key} cannot edit (403)`, (await call('PUT', `/api/timetable/${tt1.id}`, { token: tokens[key], body: { ...entry, subject: 'Hacked' } })).status === 403);
    check(`${key} cannot delete (403)`, (await call('DELETE', `/api/timetable/${tt1.id}`, { token: tokens[key] })).status === 403);
  }
  for (const key of ['student', 'faculty', 'admin', 'staff']) {
    check(`${key} can view the timetable`, (await call('GET', '/api/timetable', { token: tokens[key] })).data.entries.some((e) => e.id === tt1.id));
  }

  section('Lab timetable: validation + overlap prevention');
  const bad = (over) => call('POST', '/api/timetable', { token: tokens.staff, body: { ...entry, ...over } });
  check('department outside list rejected (400)', (await bad({ department: 'XYZ' })).status === 400);
  check('section outside list rejected (400)', (await bad({ section: 'Z' })).status === 400);
  check('invalid day rejected (400)', (await bad({ day_of_week: 'Funday' })).status === 400);
  check('end before start rejected (400)', (await bad({ start_time: '15:00', end_time: '14:00' })).status === 400);
  check('outside lab hours rejected (400)', (await bad({ start_time: '06:00', end_time: '07:00' })).status === 400);
  check('unknown lab rejected (404)', (await bad({ lab_id: 99999 })).status === 404);
  check('missing laboratory rejected (400)', (await bad({ lab_id: '' })).status === 400);
  r = await bad({ department: 'MBA', section: 'B', start_time: '14:00', end_time: '16:00' });
  check('another class in the same lab at an overlapping time -> 409', r.status === 409 && /already occupied/.test(r.data.error), JSON.stringify(r.data));
  check('back-to-back class in the same lab is allowed', (await bad({ department: 'MBA', section: 'B', start_time: '15:05', end_time: '16:00' })).status === 201);
  const lab2 = (await call('GET', '/api/labs', { token: a })).data.labs.find((l) => l.name === 'Computer Lab 2');
  r = await bad({ lab_id: lab2.id, start_time: '14:00', end_time: '15:00' });
  check('the same section cannot be in two labs at once -> 409', r.status === 409 && /already has a class/.test(r.data.error), JSON.stringify(r.data));
  check('same time in a different lab for a different section is allowed', (await bad({ lab_id: lab2.id, department: 'MCA', section: 'B', start_time: '14:00', end_time: '15:00' })).status === 201);
  check('no subject is fine (optional)', (await bad({ day_of_week: 'Tuesday', subject: '' })).status === 201);

  section('Automatic availability: timetable + bookings');
  const bk = (over) => call('POST', '/api/bookings', { token: tokens.faculty2, body: { lab_id: tlab.id, booking_date: monday, start_time: '14:00', end_time: '15:00', purpose: 'Timetable clash test', subject: 'Testing', ...over } });
  r = await bk();
  check('faculty cannot book inside the occupied timetable slot (409)', r.status === 409 && r.data.details.code === 'timetable' && /MCA Section A/.test(r.data.error), JSON.stringify(r.data));
  check('booking that only overlaps the start of the class is blocked', (await bk({ start_time: '13:00', end_time: '13:30' })).status === 409);
  check('booking that only overlaps the end of the class is blocked', (await bk({ start_time: '15:00', end_time: '15:30' })).status === 409);
  check('booking before the class (on the 30-min grid) is allowed', (await bk({ start_time: '12:00', end_time: '13:00' })).status === 201);
  check('booking right after the class is allowed (after 16:00 grid slot)', (await bk({ start_time: '16:00', end_time: '17:00' })).status === 201);
  check('same slot on a different weekday is allowed', (await bk({ booking_date: addDays(monday, 2), start_time: '14:00', end_time: '15:00' })).status === 201);
  check('another free lab stays bookable at the same time of day', (await bk({ lab_id: lab2.id, start_time: '16:00', end_time: '17:00' })).status === 201);
  check('students still cannot book (403)', (await call('POST', '/api/bookings', { token: tokens.student, body: { lab_id: tlab.id, booking_date: monday, start_time: '09:00', end_time: '10:00', purpose: 'Student try', subject: 'x' } })).status === 403);
  r = await call('GET', `/api/bookings/check?lab_id=${tlab.id}&date=${monday}&start=14:00&end=15:00`, { token: tokens.faculty2 });
  check('pre-submit check reports the timetable clash', r.data.can_book === false && r.data.problem.code === 'timetable' && r.data.timetable.length >= 1);
  r = await call('GET', `/api/availability?date=${monday}`, { token: tokens.student });
  const cc = r.data.labs.find((l) => l.id === tlab.id);
  check('availability shows the class and marks the hourly slots occupied', cc.timetable.some((x) => x.section === 'A') && cc.slots.find((x) => x.start === '14:00').state === 'timetable');
  check('availability free ranges exclude the class time', !cc.free_ranges.some((f) => f.start < '15:05' && f.end > '13:25'));
  check('other labs remain available', r.data.labs.find((l) => l.id === lab2.id).free_ranges.length > 0);
  r = await call('GET', `/api/calendar?lab_id=${tlab.id}&from=${monday}&to=${monday}`, { token: tokens.faculty });
  check('calendar shows the regular class', r.data.events.some((e) => e.type === 'timetable' && e.start === '13:25' && e.section === 'A'));
  // a timetable entry added after a booking exists: the booking is reported, and cannot be approved
  const pend = (await bk({ booking_date: addDays(monday, 14), start_time: '10:00', end_time: '11:00' })).data.booking;
  r = await call('POST', '/api/timetable', { token: tokens.staff, body: { ...entry, department: 'IT', section: 'C', start_time: '09:30', end_time: '10:30', lab_id: tlab.id } });
  check('new class that overlaps an existing booking is saved and the booking is reported', r.status === 201 && r.data.affected_bookings.some((b) => b.id === pend.id), JSON.stringify(r.data));
  r = await call('PATCH', `/api/bookings/${pend.id}/approve`, { token: a });
  check('admin cannot approve a request that now clashes with the timetable (409)', r.status === 409 && /regular timetable/.test(r.data.error), JSON.stringify(r.data));

  section('Lab timetable: edit + delete');
  r = await call('PUT', `/api/timetable/${tt1.id}`, { token: tokens.staff, body: { ...entry, start_time: '13:25', end_time: '14:15', subject: 'Python (updated)' } });
  check('lab staff edits an entry', r.status === 200 && r.data.entry.end_time === '14:15' && r.data.entry.subject === 'Python (updated)');
  r = await call('PUT', `/api/timetable/${tt1.id}`, { token: tokens.staff, body: { ...entry, department: 'MBA', section: 'B', start_time: '15:05', end_time: '15:30' } });
  check('editing into an overlap is rejected (409)', r.status === 409);
  check('booking the freed part of the slot now works', (await bk({ start_time: '14:30', end_time: '15:00', booking_date: addDays(monday, 21) })).status === 201);
  r = await call('DELETE', `/api/timetable/${tt1.id}`, { token: tokens.staff });
  check('lab staff deletes an entry', r.status === 200);
  check('deleted entry is gone (404 on repeat)', (await call('DELETE', `/api/timetable/${tt1.id}`, { token: tokens.staff })).status === 404);
  r = await call('GET', `/api/availability?date=${monday}`, { token: tokens.faculty });
  check('slot becomes free again after deletion', !r.data.labs.find((l) => l.id === tlab.id).timetable.some((x) => x.start_time === '13:25'));
  check('existing booking history is untouched', (await call('GET', '/api/bookings?tab=history', { token: f })).data.bookings.length > 5);

  section('Profile + notifications');
  r = await call('PUT', '/api/auth/password', { token: s, body: { current_password: 'bad', new_password: 'Another123' } });
  check('wrong current password rejected', r.status === 400);
  r = await call('PUT', '/api/auth/password', { token: s, body: { current_password: 'Student@123', new_password: 'Another123' } });
  check('password change works', r.status === 200 && (await login('student', '24MCA001', 'Another123')).status === 200);
  r = await call('PATCH', '/api/notifications/read-all', { token: f });
  check('mark all read', r.status === 200 && (await call('GET', '/api/notifications/unread-count', { token: f })).data.unread === 0);
  r = await call('POST', '/api/auth/forgot-password', { body: { identifier: 'priya' } });
  check('forgot password responds generically and alerts admin', r.status === 200 && (await call('GET', '/api/notifications', { token: a })).data.notifications.some((n) => n.type === 'password_reset'));

  console.log(`\n${passed} passed, ${failed} failed`);
  server.close();
  fs.rmSync(tmp, { recursive: true, force: true });
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
