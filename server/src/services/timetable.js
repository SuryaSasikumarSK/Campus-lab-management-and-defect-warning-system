/**
 * Regular (weekly) timetable helpers. A timetable entry occupies one laboratory every week on a
 * given weekday between start_time and end_time. The same functions are used by the availability
 * list, the calendar and the booking checks, so they can never disagree.
 */
const db = require('../db');
const { placeholders } = require('../utils/http');

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

/** "2026-12-14" -> "Monday" */
const dayName = (dateStr) => WEEKDAYS[new Date(`${dateStr}T00:00:00`).getDay()];

const ENTRY_SELECT = `
  SELECT t.*, l.name AS lab_name, l.block AS lab_block, u.name AS created_by_name
  FROM timetable_entries t
  JOIN laboratories l ON l.id = t.lab_id
  LEFT JOIN users u ON u.id = t.created_by`;

/** Timetable entries for the given labs on one calendar date: { [labId]: entry[] } sorted by time. */
async function timetableOn(labIds, date, client = db) {
  if (!labIds.length) return {};
  const rows = await client.all(
    `SELECT * FROM timetable_entries WHERE day_of_week = ? AND lab_id IN (${placeholders(labIds)}) ORDER BY start_time`,
    [dayName(date), ...labIds]
  );
  const map = {};
  rows.forEach((r) => (map[r.lab_id] ||= []).push(r));
  return map;
}

/** All weekly entries of one lab (for the calendar, which spans many dates). */
async function timetableForLab(labId, client = db) {
  return client.all('SELECT * FROM timetable_entries WHERE lab_id = ? ORDER BY start_time', [labId]);
}

/** First regular class that overlaps [start, end) in this lab on this date, or null. */
async function timetableClash(client, labId, date, start, end) {
  return client.get(
    `SELECT * FROM timetable_entries
     WHERE lab_id = ? AND day_of_week = ? AND start_time < ? AND end_time > ? ORDER BY start_time LIMIT 1`,
    [labId, dayName(date), end, start]
  );
}

const describe = (e) => `${e.department} Section ${e.section}${e.subject ? ` (${e.subject})` : ''}`;

module.exports = { WEEKDAYS, dayName, ENTRY_SELECT, timetableOn, timetableForLab, timetableClash, describe };
