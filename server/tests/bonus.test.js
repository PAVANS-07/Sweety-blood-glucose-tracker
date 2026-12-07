const path = require('path');
process.env.NODE_ENV = 'test';
require('dotenv').config({ path: path.resolve(__dirname, '../.env') });

const request = require('supertest');
const { createApp } = require('../src/app');
const { getPool, initDb, closePool } = require('../src/db/pool');
const { setCacheClientForTests } = require('../src/services/cache');
const { findPatientsNeedingReminder, processReminderJob } = require('../src/jobs/reminderQueue');
const { getLocalTodayISO } = require('../src/utils/dates');

const app = createApp();

function createMemoryRedis() {
  const store = new Map();
  return {
    store,
    async get(key) {
      return store.has(key) ? store.get(key) : null;
    },
    async set(key, value) {
      store.set(key, value);
      return 'OK';
    },
    async keys(pattern) {
      const prefix = pattern.endsWith('*') ? pattern.slice(0, -1) : pattern;
      return Array.from(store.keys()).filter((k) => k.startsWith(prefix));
    },
    async del(...keys) {
      let deleted = 0;
      for (const k of keys) {
        if (store.delete(k)) deleted += 1;
      }
      return deleted;
    },
  };
}

async function resetDb() {
  await getPool().query('TRUNCATE TABLE doctor_patients, readings, users RESTART IDENTITY CASCADE');
}

async function registerUser(name, email, role = 'patient') {
  return request(app)
    .post('/api/auth/register')
    .send({ name, email, password: 'password123', role });
}

describe('Bonus features: Redis cache, BullMQ reminders, and Doctor role', () => {
  beforeAll(async () => {
    await initDb();
  });

  beforeEach(async () => {
    await resetDb();
    setCacheClientForTests(null);
  });

  afterAll(async () => {
    setCacheClientForTests(null);
    await closePool();
  });

  describe('Redis report caching and invalidation', () => {
    test('caches report responses and clears user cache when readings change', async () => {
      const memoryRedis = createMemoryRedis();
      setCacheClientForTests(memoryRedis);

      const reg = await registerUser('Cache Patient', 'cache@sweety.app');
      const token = reg.body.token;
      const userId = reg.body.user.id;

      await request(app)
        .post('/api/readings')
        .set('Authorization', `Bearer ${token}`)
        .send({ date: '2026-10-15', slot: 'morning', value: 100 });

      const first = await request(app)
        .get('/api/reports?date=2026-10-15')
        .set('Authorization', `Bearer ${token}`);
      expect(first.status).toBe(200);
      expect(first.headers['x-cache']).toBe('MISS');
      expect(first.body.daily.count).toBe(1);
      expect(memoryRedis.store.has(`reports:${userId}:2026-10-15`)).toBe(true);

      const second = await request(app)
        .get('/api/reports?date=2026-10-15')
        .set('Authorization', `Bearer ${token}`);
      expect(second.status).toBe(200);
      expect(second.headers['x-cache']).toBe('HIT');
      expect(second.body.daily.count).toBe(1);

      const created = await request(app)
        .post('/api/readings')
        .set('Authorization', `Bearer ${token}`)
        .send({ date: '2026-10-15', slot: 'after_lunch', value: 140 });
      expect(created.status).toBe(201);
      expect(memoryRedis.store.size).toBe(0);

      const third = await request(app)
        .get('/api/reports?date=2026-10-15')
        .set('Authorization', `Bearer ${token}`);
      expect(third.status).toBe(200);
      expect(third.headers['x-cache']).toBe('MISS');
      expect(third.body.daily.count).toBe(2);
      expect(third.body.daily.average).toBe(120);

      await request(app)
        .delete(`/api/readings/${created.body.reading.id}`)
        .set('Authorization', `Bearer ${token}`);
      expect(memoryRedis.store.size).toBe(0);
    });
  });

  describe('BullMQ daily reminder job', () => {
    test('identifies patients with fewer than 4 readings and excludes full-day patients and doctors', async () => {
      const today = getLocalTodayISO();
      const fullPatient = await registerUser('Full Patient', 'full@sweety.app', 'patient');
      const partialPatient = await registerUser('Partial Patient', 'partial@sweety.app', 'patient');
      await registerUser('Doctor User', 'doc@sweety.app', 'doctor');

      const slots = ['morning', 'after_breakfast', 'after_lunch', 'after_dinner'];
      for (const slot of slots) {
        await request(app)
          .post('/api/readings')
          .set('Authorization', `Bearer ${fullPatient.body.token}`)
          .send({ date: today, slot, value: 110 });
      }

      await request(app)
        .post('/api/readings')
        .set('Authorization', `Bearer ${partialPatient.body.token}`)
        .send({ date: today, slot: 'morning', value: 102 });
      await request(app)
        .post('/api/readings')
        .set('Authorization', `Bearer ${partialPatient.body.token}`)
        .send({ date: today, slot: 'after_lunch', value: 138 });

      const needy = await findPatientsNeedingReminder(getPool(), today);
      expect(needy).toHaveLength(1);
      expect(needy[0]).toMatchObject({
        email: 'partial@sweety.app',
        count: 2,
      });

      const logs = [];
      const result = await processReminderJob(getPool(), today, { log: (msg) => logs.push(msg) });
      expect(result.remindedCount).toBe(1);
      expect(logs[0]).toContain('partial@sweety.app');
      expect(logs[0]).toContain('2/4 readings');
    });
  });

  describe('Doctor role and patient assignments', () => {
    test('allows assigned doctor to view patient reports and readings while blocking unassigned access', async () => {
      const patientA = await registerUser('Patient A', 'pa@sweety.app', 'patient');
      const patientB = await registerUser('Patient B', 'pb@sweety.app', 'patient');
      const doctor = await registerUser('Dr. Lin', 'drlin@sweety.app', 'doctor');

      await request(app)
        .post('/api/readings')
        .set('Authorization', `Bearer ${patientA.body.token}`)
        .send({ date: '2026-10-15', slot: 'morning', value: 96 });
      await request(app)
        .post('/api/readings')
        .set('Authorization', `Bearer ${patientB.body.token}`)
        .send({ date: '2026-10-15', slot: 'morning', value: 180 });

      const patientForbidden = await request(app)
        .get('/api/doctor/patients')
        .set('Authorization', `Bearer ${patientA.body.token}`);
      expect(patientForbidden.status).toBe(403);

      const assignRes = await request(app)
        .post('/api/doctor/patients')
        .set('Authorization', `Bearer ${doctor.body.token}`)
        .send({ email: 'pa@sweety.app' });
      expect(assignRes.status).toBe(201);
      expect(assignRes.body.patient.email).toBe('pa@sweety.app');

      const listRes = await request(app)
        .get('/api/doctor/patients')
        .set('Authorization', `Bearer ${doctor.body.token}`);
      expect(listRes.status).toBe(200);
      expect(listRes.body.patients).toHaveLength(1);
      expect(listRes.body.patients[0].reading_count).toBe(1);

      const reportA = await request(app)
        .get(`/api/doctor/patients/${patientA.body.user.id}/reports?date=2026-10-15`)
        .set('Authorization', `Bearer ${doctor.body.token}`);
      expect(reportA.status).toBe(200);
      expect(reportA.body.patient.email).toBe('pa@sweety.app');
      expect(reportA.body.daily.average).toBe(96);

      const readingsA = await request(app)
        .get(`/api/doctor/patients/${patientA.body.user.id}/readings?month=2026-10`)
        .set('Authorization', `Bearer ${doctor.body.token}`);
      expect(readingsA.status).toBe(200);
      expect(readingsA.body.readings).toHaveLength(1);

      const unassignedReportB = await request(app)
        .get(`/api/doctor/patients/${patientB.body.user.id}/reports?date=2026-10-15`)
        .set('Authorization', `Bearer ${doctor.body.token}`);
      expect(unassignedReportB.status).toBe(403);

      const unassignA = await request(app)
        .delete(`/api/doctor/patients/${patientA.body.user.id}`)
        .set('Authorization', `Bearer ${doctor.body.token}`);
      expect(unassignA.status).toBe(200);

      const revokedReportA = await request(app)
        .get(`/api/doctor/patients/${patientA.body.user.id}/reports?date=2026-10-15`)
        .set('Authorization', `Bearer ${doctor.body.token}`);
      expect(revokedReportA.status).toBe(403);
    });
  });
});
