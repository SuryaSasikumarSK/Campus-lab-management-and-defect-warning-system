# Campus Lab Booking and Defect Warning System

React + Tailwind CSS (client) / Node.js + Express (server) / MySQL (SQLite demo mode available).
Icons: Lucide React · Charts: Recharts · Calendar: React Big Calendar · Auth: JWT + bcrypt, role checks enforced on the backend.

## Quick start (no MySQL needed) — Node.js 22.5+
```bash
cd client && npm install && npm run build && cd ..
cd server && npm install
cp .env.example .env        # then set DB_CLIENT=sqlite in .env
npm start                   # open http://localhost:5001
```
Demo data is created on first start.

## Using MySQL (as in the project brief)
1. Install MySQL and make sure it is running.
2. In `server/.env` set `DB_CLIENT=mysql`, `DB_USER`, `DB_PASSWORD` (default DB name `campus_lab`).
3. `cd server && npm install && npm start` — the database and tables are created automatically (`server/src/db/schema.mysql.sql`).

## Development mode
Terminal 1: `cd server && npm run dev` · Terminal 2: `cd client && npm run dev` → http://localhost:5173

Run only one backend instance at a time. If startup reports that port 5001 is already in use, stop the backend in its other terminal with Ctrl+C before starting it again.

## Demo logins
Choose the user type on the sign-in page; the ID field changes with it.

| User type | Sign in with | Password |
|---|---|---|
| Admin / HOD | email or username: `admin` | Admin@123 |
| Faculty | Faculty ID: `FAC001` | Faculty@123 |
| Lab Staff | Staff ID: `STF001` | Staff@123 |
| Student | Roll Number: `24MCA001` | Student@123 |

IDs are not case sensitive. The ID's account must belong to the selected user type.

## Roles
- **Student** – read-only: labs, availability, calendar, equipment, warnings. Blocked from every booking/defect/admin API (403).
- **Faculty** – availability, booking form with live conflict/maintenance/defect checks, my bookings, cancel, notifications.
- **Lab Staff** – report defects (with image), update status, maintenance notes, history (only for assigned labs), and **manage the regular lab timetable**.
- **Admin/HOD** – users, labs & equipment, approve/reject/cancel bookings, defects, reports & analytics.

| Feature | Admin | Lab Staff | Faculty | Student |
|---|---|---|---|---|
| Create users | Yes | No | No | No |
| Manage / edit the regular timetable | No | Yes | No | No |
| Book labs | as before (approve/cancel) | as before | Yes | as before (read-only) |
| View availability (incl. timetable) | Yes | Yes | Yes | Yes |

## Lab timetable and automatic availability
- **Lab Staff → Lab Timetable**: pick Department, Section, Laboratory, Day, Start/End time and an optional Subject. Entries repeat every week, are stored permanently in the `timetable_entries` table and can be edited or deleted. A lab cannot hold two classes at once, and a section cannot be in two labs at once (409).
- Every booking path (create, the pre-submit check, and admin approval) checks the **regular timetable and existing bookings** together, inside one database transaction. A slot held by a class cannot be booked by anyone; other labs stay available.
- Availability, the calendar and the “in use now” status show regular classes in purple.
- Adding a class that overlaps bookings which already exist keeps those bookings but reports them to the staff member, and they cannot be approved until rescheduled.
- Timetable times are free (e.g. 13:25 - 15:05); bookings stay on 30-minute steps, so the first bookable time after a class ending 15:05 is 15:30.

## Users: ID, department and block
Create/Edit user shows a Roll Number (student), Faculty ID (faculty) or Staff ID (lab staff) field, and Department / Block are dropdowns (`server/src/constants.js`): departments MCA, MBA, MSC, ECE, EEE, IT, CSE; blocks MCA BLOCK, S&H BLOCK, EEE BLOCK, IT BLOCK. Username is optional for these users (defaults to the ID).

## Upgrading an existing database
Nothing to do: the server upgrades the database on start-up without deleting anything (`npm run migrate` does the same by hand; `migrations/` has plain SQL for MySQL and SQLite). Existing students/faculty/staff get their old username as their ID, so they can sign in straight away; change it from User Management. Old free-text departments/blocks stay as they are; to rename the old demo blocks run `npm run migrate -- --map-legacy-blocks`.

## Tests
`cd server && npm test` runs 180 API checks (roles, ID login, double-booking prevention, timetable, notifications, defects, reports).
Reset demo data: `npm run reset-db`.
