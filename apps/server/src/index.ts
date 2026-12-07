import { config } from './config.js';
import { connectDb } from './db/index.js';
import { createApp } from './app.js';
import { closeRenderer } from './export/renderer.js';

const db = await connectDb();
const app = createApp(db);
const server = app.listen(config.PORT, config.HOST, () => {
  console.log(`[studio] API listening on http://${config.HOST}:${config.PORT} (storage: ${db.driver.kind})`);
  if (db.driver.kind === 'file') console.log(`[studio] Using embedded file store in ${config.DATA_DIR}/db. Set MONGODB_URI for production.`);
});

async function shutdown(sig: string) {
  console.log(`[studio] ${sig} received, shutting down`);
  server.close();
  await closeRenderer();
  await db.driver.close();
  process.exit(0);
}
process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));
