// Drops every table and re-creates the demo data:  npm run reset-db
const db = require('../db');
const { seed } = require('../db/seed');

(async () => {
  await db.init();
  await db.dropAll();
  await seed(db);
  console.log('Database reset and demo data re-created.');
  process.exit(0);
})().catch((e) => { console.error(e.message); process.exit(1); });
