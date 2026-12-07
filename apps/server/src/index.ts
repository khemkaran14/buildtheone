import { config } from './config.js';
import { connectDb } from './db/index.js';
import { createApp } from './app.js';
import { closeRenderer } from './export/renderer.js';
import { migrateToWorkspaces } from './lib/workspace.js';
import { log } from './lib/log.js';

if (config.SENTRY_DSN) {
  // Optional error reporting; loaded only when configured. Request bodies and cookies are never sent.
  const Sentry = await import('@sentry/node');
  Sentry.init({ dsn: config.SENTRY_DSN, tracesSampleRate: 0 });
  process.on('unhandledRejection', (e) => Sentry.captureException(e));
}

const db = await connectDb();
const migrated = await migrateToWorkspaces(db);
if (migrated) log.info({ migrated }, 'migrated existing accounts to workspaces');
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
