import { migrate, pool } from './db.js';
import { SolanaWatcher } from './solana.js';
import { startServer } from './server.js';

async function main() {
  await migrate();
  const watcher = new SolanaWatcher();
  await startServer(watcher);
  await watcher.start();
}

main().catch(async (e) => {
  console.error(e);
  await pool.end();
  process.exit(1);
});


