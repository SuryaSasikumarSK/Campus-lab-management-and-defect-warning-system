/**
 * Demo data for the college demonstration. Dates are relative to "today",
 * so the app always looks alive no matter when it is first started.
 */
const bcrypt = require('bcryptjs');
const { today, addDays, nowStamp } = require('../utils/time');

// Demo sign-in IDs: karthik 24MCA001 (student), priya FAC001 (faculty), murugan STF001 (lab staff), admin (admin)
const PASSWORDS = { admin: 'Admin@123', faculty: 'Faculty@123', lab_staff: 'Staff@123', student: 'Student@123' };

async function seed(db) {
  const stamp = nowStamp();
  const T = today();
  const at = (days, time = '09:00') => `${addDays(T, days)} ${time}:00`;
  const hash = Object.fromEntries(await Promise.all(Object.entries(PASSWORDS).map(async ([k, v]) => [k, await bcrypt.hash(v, 10)])));

  /* ---------------- users ---------------- */
  // [name, email, username, role, department, block, phone, user_code (Roll No / Faculty ID / Staff ID)]
  const users = [
    ['Dr. Ramesh Kumar', 'admin@college.edu', 'admin', 'admin', 'MCA', null, '9840011001', null],
    ['Dr. Priya Raman', 'priya@college.edu', 'priya', 'faculty', 'MCA', 'MCA BLOCK', '9840011002', 'FAC001'],
    ['Prof. Arun Kumar', 'arun@college.edu', 'arun', 'faculty', 'MCA', 'MCA BLOCK', '9840011003', 'FAC002'],
    ['Dr. Kavitha Subramanian', 'kavitha@college.edu', 'kavitha', 'faculty', 'ECE', 'EEE BLOCK', '9840011004', 'FAC003'],
    ['Prof. Suresh Babu', 'suresh@college.edu', 'suresh', 'faculty', 'MSC', 'S&H BLOCK', '9840011005', 'FAC004'],
    ['Murugan K', 'murugan@college.edu', 'murugan', 'lab_staff', 'MCA', 'MCA BLOCK', '9840011006', 'STF001'],
    ['Lakshmi P', 'lakshmi@college.edu', 'lakshmi', 'lab_staff', 'EEE', 'EEE BLOCK', '9840011007', 'STF002'],
    ['Karthik R', 'karthik@college.edu', 'karthik', 'student', 'MCA', null, null, '24MCA001'],
    ['Divya S', 'divya@college.edu', 'divya', 'student', 'ECE', null, null, '24ECE001'],
  ];
  const U = {};
  for (const [name, email, username, role, department, block, phone, userCode] of users) {
    const { insertId } = await db.run(
      `INSERT INTO users (name, email, username, user_code, password_hash, role, department, block, phone, is_active, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`,
      [name, email, username, userCode, hash[role], role, department, block, phone, stamp, stamp]
    );
    U[username] = insertId;
  }

  /* ---------------- laboratories + equipment ---------------- */
  const labs = [
    ['Computer Lab 1', 'MCA BLOCK', 'Ground Floor', 60, 'General programming lab with 60 workstations.', 'murugan', 'CL1', 'computer'],
    ['Computer Lab 2', 'MCA BLOCK', 'First Floor', 60, 'Programming and database lab.', 'murugan', 'CL2', 'computer'],
    ['Networking Lab', 'MCA BLOCK', 'Second Floor', 40, 'Routers, switches and cabling practice.', 'murugan', 'NET', 'network'],
    ['Electronics Lab', 'EEE BLOCK', 'Ground Floor', 45, 'Analog and digital circuit experiments.', 'lakshmi', 'ELE', 'electronics'],
    ['Embedded Systems Lab', 'EEE BLOCK', 'First Floor', 40, 'Microcontroller and IoT development kits.', 'lakshmi', 'EMB', 'electronics'],
    ['Physics Lab', 'S&H BLOCK', 'Ground Floor', 50, 'Optics, mechanics and electricity experiments.', 'lakshmi', 'PHY', 'physics'],
    ['Chemistry Lab', 'S&H BLOCK', 'First Floor', 50, 'Analytical and organic chemistry practicals.', 'lakshmi', 'CHE', 'physics'],
    ['Project Lab', 'S&H BLOCK', 'Second Floor', 30, 'Final-year project work and prototyping.', 'lakshmi', 'PRJ', 'electronics'],
  ];
  const L = {};
  const E = {};
  for (const [name, block, location, capacity, description, staff, code, kind] of labs) {
    const { insertId } = await db.run(
      `INSERT INTO laboratories (name, block, location, capacity, description, status, staff_id, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, 'available', ?, ?, ?)`,
      [name, block, location, capacity, description, U[staff], stamp, stamp]
    );
    L[code] = insertId;
    const equipment = [
      ['Projector', `${code}-PRJ-01`, 'Projector'],
      ['Wi-Fi Router', `${code}-NET-01`, 'Network'],
      ['Air Conditioner', `${code}-AC-01`, 'Electrical'],
    ];
    if (kind === 'computer') equipment.push(['Desktop Computer', `${code}-PC-001`, 'Computer'], ['Desktop Computer', `${code}-PC-002`, 'Computer'], ['Desktop Computer', `${code}-PC-003`, 'Computer']);
    if (kind === 'network') equipment.push(['Cisco Switch', `${code}-SW-01`, 'Network'], ['Core Router', `${code}-RT-01`, 'Network']);
    if (kind === 'electronics') equipment.push(['Digital Oscilloscope', `${code}-OSC-01`, 'Hardware'], ['Function Generator', `${code}-FG-01`, 'Hardware']);
    if (kind === 'physics') equipment.push(['Optical Bench', `${code}-OB-01`, 'Hardware'], ['Spectrometer', `${code}-SP-01`, 'Hardware']);
    for (const [ename, ecode, ecat] of equipment) {
      const r = await db.run(
        "INSERT INTO equipment (lab_id, name, equipment_code, category, status, created_at) VALUES (?, ?, ?, ?, 'working', ?)",
        [insertId, ename, ecode, ecat, stamp]
      );
      E[ecode] = r.insertId;
    }
  }

  /* ---------------- bookings ---------------- */
  const booking = (lab, fac, day, start, end, subject, purpose, status = 'approved', extra = {}) =>
    db.run(
      `INSERT INTO bookings (lab_id, faculty_id, booking_date, start_time, end_time, purpose, subject, status, admin_remarks, cancel_reason, cancelled_by, reviewed_by, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [L[lab], U[fac], addDays(T, day), start, end, purpose, subject, status, extra.remarks || null, extra.reason || null,
        extra.cancelledBy ? U[extra.cancelledBy] : null, status === 'pending' ? null : U.admin, at(Math.min(day - 2, -1)), at(Math.min(day - 1, 0))]
    );

  // history for the last 5 weeks (one booking per lab per day at most, so nothing overlaps)
  const slots = [['08:00', '10:00'], ['10:00', '12:00'], ['13:00', '15:00'], ['15:00', '17:00']];
  const facultyCycle = ['priya', 'arun', 'kavitha', 'suresh'];
  const subjects = ['Data Structures', 'DBMS', 'Computer Networks', 'Digital Circuits', 'Microcontrollers', 'Engineering Physics', 'Python Programming', 'Project Review'];
  const codes = ['CL1', 'CL2', 'NET', 'ELE', 'EMB', 'PHY', 'CHE'];
  for (let d = 1; d <= 35; d++) {
    for (let i = 0; i < codes.length; i++) {
      if ((d * 7 + i * 3) % 5 >= 3) continue;
      const code = codes[i];
      const [s, e] = slots[(d + i) % 4];
      const fac = facultyCycle[(d + i) % 4];
      const subject = subjects[(d + i * 2) % subjects.length];
      const status = (d * 3 + i) % 13 === 0 ? 'rejected' : (d + i * 5) % 17 === 0 ? 'cancelled' : 'approved';
      await booking(code, fac, -d, s, e, subject, `${subject} practical session`, status,
        status === 'rejected' ? { remarks: 'Clashes with a scheduled department activity.' } : status === 'cancelled' ? { reason: 'Class rescheduled', cancelledBy: fac } : {});
    }
  }
  // today and the coming days
  await booking('CL1', 'priya', 0, '10:00', '12:00', 'Data Structures', 'Linked list implementation lab');
  await booking('ELE', 'kavitha', 0, '13:00', '15:00', 'Digital Circuits', 'Flip-flop experiments');
  await booking('CL2', 'arun', 0, '15:00', '17:00', 'DBMS', 'SQL queries practice', 'pending');
  await booking('CL1', 'priya', 1, '09:00', '11:00', 'Python Programming', 'Python mini-project work', 'approved');
  await booking('CL2', 'arun', 1, '10:00', '12:00', 'DBMS', 'Mini-project database design', 'pending');
  await booking('ELE', 'kavitha', 1, '09:00', '10:00', 'Digital Circuits', 'Extra revision session', 'rejected', { remarks: 'Lab is reserved for an external exam.' });
  await booking('NET', 'arun', 2, '14:00', '16:00', 'Computer Networks', 'Subnetting and routing practical');
  await booking('EMB', 'kavitha', 2, '10:00', '12:00', 'Microcontrollers', 'Arduino interfacing demo', 'cancelled', { reason: 'Faculty on official duty', cancelledBy: 'kavitha' });
  await booking('PHY', 'suresh', 3, '10:00', '12:00', 'Engineering Physics', 'Spectrometer practical', 'pending');
  await booking('EMB', 'kavitha', 4, '13:00', '16:00', 'Microcontrollers', 'IoT sensor project', 'approved');
  await booking('CL1', 'arun', 5, '13:00', '15:00', 'Data Structures', 'Tree traversal lab', 'approved');

  /* ---------------- regular weekly timetable (kept clear of the demo bookings above) ---------------- */
  const timetable = [
    ['NET', 'MCA', 'A', 'Monday', '08:00', '09:40', 'Computer Networks', 'murugan'],
    ['NET', 'MCA', 'B', 'Wednesday', '08:00', '09:40', 'Computer Networks', 'murugan'],
    ['EMB', 'ECE', 'A', 'Tuesday', '08:00', '09:40', 'Microcontrollers', 'lakshmi'],
    ['EMB', 'ECE', 'B', 'Thursday', '08:00', '09:40', 'Microcontrollers', 'lakshmi'],
    ['ELE', 'EEE', 'A', 'Monday', '15:30', '17:00', 'Digital Circuits', 'lakshmi'],
    ['ELE', 'ECE', 'A', 'Friday', '15:30', '17:00', 'Digital Circuits', 'lakshmi'],
    ['PHY', 'MSC', 'A', 'Wednesday', '08:00', '09:40', 'Engineering Physics', 'lakshmi'],
    ['CHE', 'MSC', 'B', 'Monday', '13:25', '15:05', 'Organic Chemistry', 'lakshmi'],
  ];
  for (const [lab, dept, section, day, start, end, subject, by] of timetable) {
    await db.run(
      `INSERT INTO timetable_entries (lab_id, department, section, day_of_week, start_time, end_time, subject, created_by, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [L[lab], dept, section, day, start, end, subject, U[by], stamp, stamp]
    );
  }

  /* ---------------- defects ---------------- */
  const defect = async (lab, eq, ename, description, category, priority, status, reporter, daysAgo, note) => {
    const rep = addDays(T, -daysAgo);
    const { insertId } = await db.run(
      `INSERT INTO defects (lab_id, equipment_id, equipment_name, equipment_code, description, category, priority, status, reported_by, reported_date, resolved_at, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [L[lab], eq ? E[eq] : null, ename, eq || null, description, category, priority, status, U[reporter], rep,
        status === 'resolved' ? at(-Math.max(daysAgo - 2, 0), '16:00') : null, at(-daysAgo, '10:00'), at(-Math.max(daysAgo - 1, 0), '10:00')]
    );
    await db.run(
      `INSERT INTO maintenance_records (lab_id, equipment_id, defect_id, record_type, title, notes, status, performed_by, created_at)
       VALUES (?, ?, ?, 'defect_update', 'Defect reported', ?, 'reported', ?, ?)`,
      [L[lab], eq ? E[eq] : null, insertId, description, U[reporter], at(-daysAgo, '10:00')]
    );
    if (status !== 'reported') {
      await db.run(
        `INSERT INTO maintenance_records (lab_id, equipment_id, defect_id, record_type, title, notes, status, performed_by, created_at)
         VALUES (?, ?, ?, 'defect_update', ?, ?, ?, ?, ?)`,
        [L[lab], eq ? E[eq] : null, insertId, status === 'resolved' ? 'Status changed to Resolved' : 'Status changed to Under maintenance', note, status, U[reporter], at(-Math.max(daysAgo - 1, 0), '11:00')]
      );
    }
    if (eq) await db.run('UPDATE equipment SET status = ? WHERE id = ?', [status === 'resolved' ? 'working' : status === 'under_maintenance' ? 'under_maintenance' : 'faulty', E[eq]]);
    return insertId;
  };
  await defect('CL2', 'CL2-PC-003', 'Desktop Computer', 'Computer in Lab 2 is not working - it does not power on.', 'computer', 'high', 'under_maintenance', 'murugan', 2, 'Power supply unit sent for replacement.');
  await defect('CL1', 'CL1-PRJ-01', 'Projector', 'Projector in Lab 1 requires maintenance - image is dim and flickering.', 'projector', 'medium', 'reported', 'murugan', 1, null);
  await defect('NET', 'NET-NET-01', 'Wi-Fi Router', 'Internet unavailable in MCA BLOCK - uplink to the main switch is down.', 'network', 'critical', 'reported', 'murugan', 0, null);
  await defect('ELE', 'ELE-AC-01', 'Air Conditioner', 'Air conditioner is leaking water near the instructor desk.', 'electrical', 'low', 'resolved', 'lakshmi', 9, 'Drain pipe cleaned and tested.');
  await defect('PHY', 'PHY-SP-01', 'Spectrometer', 'Spectrometer calibration is drifting.', 'hardware', 'medium', 'resolved', 'lakshmi', 14, 'Recalibrated by the vendor.');
  await defect('EMB', null, 'USB Hub', 'USB hub on bench 4 has two dead ports.', 'hardware', 'low', 'resolved', 'lakshmi', 20, 'Replaced with a new hub.');

  /* ---------------- a lab under maintenance ---------------- */
  await db.run("UPDATE laboratories SET status = 'maintenance' WHERE id = ?", [L.PRJ]);
  await db.run(
    `INSERT INTO maintenance_records (lab_id, record_type, title, notes, status, start_date, performed_by, created_at)
     VALUES (?, 'lab_maintenance', 'Laboratory under maintenance', 'Electrical wiring upgrade and bench repainting.', 'ongoing', ?, ?, ?)`,
    [L.PRJ, addDays(T, -3), U.admin, at(-3, '09:00')]
  );
  await db.run(
    `INSERT INTO maintenance_records (lab_id, record_type, title, notes, status, start_date, end_date, performed_by, created_at)
     VALUES (?, 'lab_maintenance', 'Laboratory under maintenance', 'Annual deep clean and network re-cabling.', 'completed', ?, ?, ?, ?)`,
    [L.CHE, addDays(T, -20), addDays(T, -17), U.admin, at(-20, '09:00')]
  );

  /* ---------------- a few starter notifications ---------------- */
  const note = (user, type, title, message, lab, ago) =>
    db.run(
      `INSERT INTO notifications (user_id, type, title, message, lab_id, is_read, created_at) VALUES (?, ?, ?, ?, ?, 0, ?)`,
      [U[user], type, title, message, L[lab] || null, at(-ago, '12:30')]
    );
  await note('priya', 'booking_approved', 'Booking approved', 'Your booking for Computer Lab 1 today, 10:00-12:00 was approved.', 'CL1', 0);
  await note('arun', 'maintenance_warning', 'Equipment problem in Computer Lab 2', 'A computer in Computer Lab 2 (MCA BLOCK) is under maintenance. Some workstations may be unavailable.', 'CL2', 1);
  await note('arun', 'slot_available', 'Slot available: Computer Lab 2', 'Computer Lab 2 (MCA BLOCK) is free today from 08:00 to 10:00. The earlier booking was cancelled at short notice. Book it from the Lab Booking page.', 'CL2', 0);
  await note('admin', 'booking_request', 'New booking request', 'Prof. Arun Kumar requested Computer Lab 2 for "SQL queries practice".', 'CL2', 0);
  await note('admin', 'defect_reported', 'New defect: Wi-Fi Router', 'Murugan K reported a critical network issue in Networking Lab (MCA BLOCK).', 'NET', 0);
  await note('murugan', 'defect_updated', 'Defect under maintenance: Desktop Computer', 'Desktop Computer in Computer Lab 2 is now "Under maintenance".', 'CL2', 1);
  await note('lakshmi', 'maintenance_warning', 'Project Lab is under maintenance', 'Project Lab (S&H BLOCK) has entered maintenance: Electrical wiring upgrade.', 'PRJ', 3);
}

module.exports = { seed, PASSWORDS };
