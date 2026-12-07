const fs = require('fs');
const path = require('path');
const { Pool } = require('pg');

let pool;

function getDatabaseUrl() {
  if (process.env.NODE_ENV === 'test' && process.env.TEST_DATABASE_URL) {
    return process.env.TEST_DATABASE_URL;
  }
  return process.env.DATABASE_URL;
}

function getPool() {
  if (!pool) {
    const connectionString = getDatabaseUrl();
    if (!connectionString) {
      throw new Error('DATABASE_URL (or TEST_DATABASE_URL in test mode) is not set.');
    }
    pool = new Pool({ connectionString });
  }
  return pool;
}

async function initDb() {
  const schemaPath = path.join(__dirname, 'schema.sql');
  const schemaSql = fs.readFileSync(schemaPath, 'utf8');
  await getPool().query(schemaSql);
}

async function closePool() {
  if (pool) {
    await pool.end();
    pool = null;
  }
}

module.exports = {
  getPool,
  initDb,
  closePool,
};
