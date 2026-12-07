const Redis = require('ioredis');

const REPORT_TTL_SECONDS = 300;

let redisClient = null;
let redisReady = false;
let customClient = null;
let warnedUnavailable = false;

function getReportCacheKey(userId, date) {
  return `reports:${userId}:${date}`;
}

function getReportCachePrefix(userId) {
  return `reports:${userId}:`;
}

async function initRedisCache() {
  if (customClient) {
    redisReady = true;
    return true;
  }

  const redisUrl = process.env.REDIS_URL;
  if (!redisUrl) {
    return false;
  }

  if (redisClient && redisReady) {
    return true;
  }

  try {
    redisClient = new Redis(redisUrl, {
      lazyConnect: true,
      maxRetriesPerRequest: 1,
      enableOfflineQueue: false,
      retryStrategy: () => null,
    });
    redisClient.on('error', () => {});
    await redisClient.connect();
    await redisClient.ping();
    redisReady = true;
    console.log(`Redis cache connected (${redisUrl}).`);
    return true;
  } catch (err) {
    if (!warnedUnavailable) {
      console.log(`Redis unavailable (${err.message}); report caching disabled.`);
      warnedUnavailable = true;
    }
    if (redisClient) {
      redisClient.disconnect();
      redisClient = null;
    }
    redisReady = false;
    return false;
  }
}

function getActiveClient() {
  if (customClient) return customClient;
  if (redisClient && redisReady) return redisClient;
  return null;
}

function setCacheClientForTests(client) {
  customClient = client || null;
  redisReady = Boolean(client);
}

async function getCachedReport(userId, date) {
  const client = getActiveClient();
  if (!client) return null;
  try {
    const raw = await client.get(getReportCacheKey(userId, date));
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

async function setCachedReport(userId, date, payload) {
  const client = getActiveClient();
  if (!client) return;
  try {
    await client.set(
      getReportCacheKey(userId, date),
      JSON.stringify(payload),
      'EX',
      REPORT_TTL_SECONDS
    );
  } catch {
    // Cache write errors should never fail the HTTP request
  }
}

async function invalidateUserReportCache(userId) {
  const client = getActiveClient();
  if (!client) return;
  try {
    const pattern = `${getReportCachePrefix(userId)}*`;
    if (typeof client.keys === 'function') {
      const keys = await client.keys(pattern);
      if (keys.length > 0) {
        await client.del(...keys);
      }
    }
  } catch {
    // Cache invalidation errors should never fail the mutation
  }
}

async function closeRedisCache() {
  if (redisClient) {
    await redisClient.quit().catch(() => redisClient.disconnect());
    redisClient = null;
    redisReady = false;
  }
}

module.exports = {
  REPORT_TTL_SECONDS,
  getReportCacheKey,
  initRedisCache,
  setCacheClientForTests,
  getCachedReport,
  setCachedReport,
  invalidateUserReportCache,
  closeRedisCache,
};
