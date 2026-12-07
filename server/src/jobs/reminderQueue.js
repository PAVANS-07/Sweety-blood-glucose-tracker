const { Queue, Worker } = require('bullmq');
const Redis = require('ioredis');
const { getPool } = require('../db/pool');
const { getLocalTodayISO } = require('../utils/dates');

const REMINDER_QUEUE_NAME = 'daily-reminders';

let reminderQueue = null;
let reminderWorker = null;
let queueConnection = null;
let workerConnection = null;

async function findPatientsNeedingReminder(pool, date = getLocalTodayISO()) {
  const result = await pool.query(
    `SELECT u.id, u.name, u.email, COUNT(r.id)::int AS count
     FROM users u
     LEFT JOIN readings r
       ON r.user_id = u.id AND r.reading_date = $1
     WHERE u.role = 'patient'
     GROUP BY u.id, u.name, u.email
     HAVING COUNT(r.id) < 4
     ORDER BY u.id ASC`,
    [date]
  );
  return result.rows;
}

async function processReminderJob(pool, date = getLocalTodayISO(), logger = console) {
  const patients = await findPatientsNeedingReminder(pool, date);
  const logs = patients.map((p) => {
    const line = `[Daily Reminder] ${p.name} (${p.email}) has ${p.count}/4 readings logged for ${date}.`;
    logger.log(line);
    return { userId: p.id, email: p.email, count: p.count, date, message: line };
  });
  return { date, remindedCount: logs.length, logs };
}

function createBullConnection(redisUrl) {
  const conn = new Redis(redisUrl, {
    maxRetriesPerRequest: null,
    enableReadyCheck: false,
    lazyConnect: true,
    retryStrategy: () => null,
  });
  conn.on('error', () => {});
  return conn;
}

async function startReminderScheduler() {
  const redisUrl = process.env.REDIS_URL;
  if (!redisUrl) {
    return { started: false, reason: 'REDIS_URL not configured' };
  }

  try {
    queueConnection = createBullConnection(redisUrl);
    await queueConnection.connect();
    await queueConnection.ping();

    workerConnection = createBullConnection(redisUrl);
    await workerConnection.connect();

    reminderQueue = new Queue(REMINDER_QUEUE_NAME, { connection: queueConnection });
    reminderWorker = new Worker(
      REMINDER_QUEUE_NAME,
      async (job) => {
        const targetDate = job.data?.date || getLocalTodayISO();
        return processReminderJob(getPool(), targetDate);
      },
      { connection: workerConnection }
    );

    const cronPattern = process.env.REMINDER_CRON || '0 20 * * *';
    await reminderQueue.upsertJobScheduler(
      'daily-glucose-reminder',
      { pattern: cronPattern },
      { name: 'check-daily-readings', data: {} }
    );

    console.log(`BullMQ daily reminder worker started (cron: ${cronPattern}).`);
    return { started: true };
  } catch (err) {
    await stopReminderScheduler();
    return { started: false, reason: err.message };
  }
}

async function triggerReminderJobNow(date = getLocalTodayISO()) {
  if (reminderQueue) {
    return reminderQueue.add('check-daily-readings', { date });
  }
  return processReminderJob(getPool(), date);
}

async function stopReminderScheduler() {
  if (reminderWorker) {
    await reminderWorker.close().catch(() => {});
    reminderWorker = null;
  }
  if (reminderQueue) {
    await reminderQueue.close().catch(() => {});
    reminderQueue = null;
  }
  if (workerConnection) {
    await workerConnection.quit().catch(() => workerConnection.disconnect());
    workerConnection = null;
  }
  if (queueConnection) {
    await queueConnection.quit().catch(() => queueConnection.disconnect());
    queueConnection = null;
  }
}

module.exports = {
  REMINDER_QUEUE_NAME,
  findPatientsNeedingReminder,
  processReminderJob,
  startReminderScheduler,
  triggerReminderJobNow,
  stopReminderScheduler,
};
