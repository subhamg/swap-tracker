import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { getLatestSwaps } from './db.js';
import { SolanaWatcher } from './solana.js';
import { config } from './config.js';
import { WebSocketServer } from 'ws';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export async function startServer(watcher: SolanaWatcher) {
  const app = express();

  // Static frontend
  app.use(express.static(path.join(__dirname, '../public')));

  // REST: latest swaps
  app.get('/swaps/latest', async (req, res) => {
    const limit = Math.min(parseInt((req.query.limit as string) || '10', 10), 100);
    const swaps = await getLatestSwaps(limit);
    res.json(swaps);
  });

  app.get('/slot', (req, res) => {
    res.json({ slot: watcher.getLastSlot() });
  });

  const server = app.listen(config.port, () => {
    console.log(`HTTP server listening on http://localhost:${config.port}`);
  });

  // WebSocket for live swaps
  const wss = new WebSocketServer({ server, path: '/ws' });
  watcher.onSwap((swap) => {
    if (!swap) return;
    const payload = JSON.stringify({ type: 'swap', data: swap });
    wss.clients.forEach((client: any) => {
      if (client.readyState === 1) client.send(payload);
    });
  });

  return { app, server, wss };
}


