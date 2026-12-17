const config = require('./config');
const db = require('./db');
const app = require('./app');
const { seed, PASSWORDS } = require('./db/seed');

async function start() {
  await db.init();
  const { n } = await db.get('SELECT COUNT(*) AS n FROM users');
  if (n === 0 && config.seedDemoData) {
    await seed(db);
    console.log('Demo data created. Sign in with admin@college.edu / ' + PASSWORDS.admin);
  } else if (n === 0) {
    console.log('Database is empty. Set SEED_DEMO_DATA=true or create the first admin manually.');
  }
  await new Promise((resolve, reject) => {
    const server = app.listen(config.port, resolve);
    server.once('error', reject);
  });
  console.log(`Campus Lab API running on http://localhost:${config.port}  (database: ${db.client})`);
}

start().catch((err) => {
  if (err.code === 'EADDRINUSE') {
    console.error(
      `\nPort ${config.port} is already in use. Stop the other server instance (Ctrl+C in its terminal), then try again.`
    );
  } else {
    console.error('\nFailed to start the server:\n ', err.message);
  }
  process.exit(1);
});
