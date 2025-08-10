import { migrate, pool } from '../db.js';

async function run() {
  await migrate();
  console.log('Migration complete');
  await pool.end();
}

run().catch(async (e) => {
  console.error(e);
  await pool.end();
  process.exit(1);
});


