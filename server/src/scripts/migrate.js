/**
 * Upgrades an existing database to the timetable / ID-login version.   npm run migrate
 *
 * Everything here is also done automatically when the server starts, so running it by hand is optional.
 * It is safe to run repeatedly and never deletes data:
 *   - adds users.user_code (Roll Number / Faculty ID / Staff ID) and fills it from each existing username
 *   - creates the timetable_entries table
 *
 *   npm run migrate -- --map-legacy-blocks
 *     (optional) renames the old demo block names so they match the new Block dropdown:
 *     Block A -> MCA BLOCK, Block B -> EEE BLOCK, Block C -> S&H BLOCK (users and laboratories).
 */
const db = require('../db');

const LEGACY_BLOCKS = { 'Block A': 'MCA BLOCK', 'Block B': 'EEE BLOCK', 'Block C': 'S&H BLOCK' };

(async () => {
  await db.init(); // runs the schema + migration
  const { n } = await db.get("SELECT COUNT(*) AS n FROM users WHERE user_code IS NOT NULL");
  console.log(`Database is up to date. ${n} user(s) have a Roll Number / Faculty ID / Staff ID.`);

  if (process.argv.includes('--map-legacy-blocks')) {
    for (const [from, to] of Object.entries(LEGACY_BLOCKS)) {
      const u = await db.run('UPDATE users SET block = ? WHERE block = ?', [to, from]);
      const l = await db.run('UPDATE laboratories SET block = ? WHERE block = ?', [to, from]);
      console.log(`  ${from} -> ${to}: ${u.changes} user(s), ${l.changes} laboratory(ies)`);
    }
  }
  process.exit(0);
})().catch((e) => { console.error(e.message); process.exit(1); });
