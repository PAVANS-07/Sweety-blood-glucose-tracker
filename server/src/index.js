const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../.env') });

const { createApp } = require('./app');
const { initDb } = require('./db/pool');

const PORT = Number(process.env.PORT) || 4000;

async function start() {
  await initDb();
  const app = createApp();
  app.listen(PORT, () => {
    console.log(`Sweety API listening on http://localhost:${PORT}`);
  });
}

start().catch((err) => {
  console.error('Failed to start server:', err.message);
  process.exit(1);
});
