const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../.env') });

const { createApp } = require('./app');
const { initDb, closePool } = require('./db/pool');
const { initRedisCache, closeRedisCache } = require('./services/cache');
const { startReminderScheduler, stopReminderScheduler } = require('./jobs/reminderQueue');

const PORT = Number(process.env.PORT) || 4000;

async function start() {
  await initDb();
  await initRedisCache();
  await startReminderScheduler();

  const app = createApp();
  const server = app.listen(PORT, () => {
    console.log(`Sweety API listening on http://localhost:${PORT}`);
  });

  async function shutdown() {
    server.close(async () => {
      await stopReminderScheduler();
      await closeRedisCache();
      await closePool();
      process.exit(0);
    });
  }

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

start().catch((err) => {
  console.error('Failed to start server:', err.message);
  process.exit(1);
});
