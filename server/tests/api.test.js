const path = require('path');
process.env.NODE_ENV = 'test';
require('dotenv').config({ path: path.resolve(__dirname, '../.env') });

const request = require('supertest');
const { createApp } = require('../src/app');
const { getPool, initDb, closePool } = require('../src/db/pool');
const { getLocalTodayISO } = require('../src/utils/dates');

const app = createApp();

function getTomorrowLocalISO() {
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  return getLocalTodayISO(tomorrow);
}

async function resetDb() {
  const pool = getPool();
  await pool.query('TRUNCATE TABLE readings, users RESTART IDENTITY CASCADE');
}

async function registerUser(name, email, password = 'password123') {
  const res = await request(app)
    .post('/api/auth/register')
    .send({ name, email, password });
  return res;
}

describe('Sweety API integration tests', () => {
  beforeAll(async () => {
    await initDb();
  });

  beforeEach(async () => {
    await resetDb();
  });

  afterAll(async () => {
    await closePool();
  });

  describe('Auth', () => {
    test('registers user, stores bcrypt hash (never plaintext), and returns profile on /me', async () => {
      const regRes = await registerUser('Alice Test', 'ALICE@Example.com', 'password123');
      expect(regRes.status).toBe(201);
      expect(regRes.body.token).toBeTruthy();
      expect(regRes.body.user).toMatchObject({
        name: 'Alice Test',
        email: 'alice@example.com',
      });
      expect(regRes.body.user.password_hash).toBeUndefined();
      expect(regRes.body.user.password).toBeUndefined();

      const dbRes = await getPool().query('SELECT password_hash FROM users WHERE email = $1', [
        'alice@example.com',
      ]);
      expect(dbRes.rows).toHaveLength(1);
      expect(dbRes.rows[0].password_hash).not.toBe('password123');
      expect(dbRes.rows[0].password_hash).toMatch(/^\$2[aby]\$10\$/);

      const loginRes = await request(app)
        .post('/api/auth/login')
        .send({ email: 'alice@example.com', password: 'password123' });
      expect(loginRes.status).toBe(200);
      expect(loginRes.body.token).toBeTruthy();
      expect(loginRes.body.user.password_hash).toBeUndefined();

      const meRes = await request(app)
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${loginRes.body.token}`);
      expect(meRes.status).toBe(200);
      expect(meRes.body.user.email).toBe('alice@example.com');
      expect(meRes.body.user.password_hash).toBeUndefined();
    });

    test('returns unified error message on invalid login credentials', async () => {
      await registerUser('Alice Test', 'alice@example.com', 'password123');

      const badPass = await request(app)
        .post('/api/auth/login')
        .send({ email: 'alice@example.com', password: 'wrongpassword' });
      expect(badPass.status).toBe(401);
      expect(badPass.body.message).toBe('Invalid email or password.');

      const badEmail = await request(app)
        .post('/api/auth/login')
        .send({ email: 'nobody@example.com', password: 'password123' });
      expect(badEmail.status).toBe(401);
      expect(badEmail.body.message).toBe('Invalid email or password.');
    });
  });

  describe('User isolation', () => {
    test('user A cannot see, update, or delete user B readings', async () => {
      const userA = await registerUser('User A', 'a@sweety.app');
      const userB = await registerUser('User B', 'b@sweety.app');
      const tokenA = userA.body.token;
      const tokenB = userB.body.token;

      const createdB = await request(app)
        .post('/api/readings')
        .set('Authorization', `Bearer ${tokenB}`)
        .send({ date: '2026-10-15', slot: 'morning', value: 112 });
      expect(createdB.status).toBe(201);
      const readingBId = createdB.body.reading.id;

      const listA = await request(app)
        .get('/api/readings')
        .set('Authorization', `Bearer ${tokenA}`);
      expect(listA.status).toBe(200);
      expect(listA.body.readings).toHaveLength(0);

      const reportA = await request(app)
        .get('/api/reports?date=2026-10-15')
        .set('Authorization', `Bearer ${tokenA}`);
      expect(reportA.status).toBe(200);
      expect(reportA.body.daily.count).toBe(0);

      const updateAttempt = await request(app)
        .put(`/api/readings/${readingBId}`)
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ date: '2026-10-15', slot: 'morning', value: 120 });
      expect(updateAttempt.status).toBe(404);

      const deleteAttempt = await request(app)
        .delete(`/api/readings/${readingBId}`)
        .set('Authorization', `Bearer ${tokenA}`);
      expect(deleteAttempt.status).toBe(404);
    });
  });

  describe('Readings validation and CRUD', () => {
    let token;

    beforeEach(async () => {
      const reg = await registerUser('Patient One', 'p1@sweety.app');
      token = reg.body.token;
    });

    test('enforces all 5 exact assignment validation messages', async () => {
      const missingRes = await request(app)
        .post('/api/readings')
        .set('Authorization', `Bearer ${token}`)
        .send({ date: '2026-10-15', slot: 'morning', value: '' });
      expect(missingRes.status).toBe(400);
      expect(missingRes.body.message).toBe('Please enter a glucose value.');

      const lowRes = await request(app)
        .post('/api/readings')
        .set('Authorization', `Bearer ${token}`)
        .send({ date: '2026-10-15', slot: 'morning', value: 39 });
      expect(lowRes.status).toBe(400);
      expect(lowRes.body.message).toBe('Value must be between 40 and 600 mg/dl.');

      const highRes = await request(app)
        .post('/api/readings')
        .set('Authorization', `Bearer ${token}`)
        .send({ date: '2026-10-15', slot: 'morning', value: 601 });
      expect(highRes.status).toBe(400);
      expect(highRes.body.message).toBe('Value must be between 40 and 600 mg/dl.');

      const decimalRes = await request(app)
        .post('/api/readings')
        .set('Authorization', `Bearer ${token}`)
        .send({ date: '2026-10-15', slot: 'morning', value: 110.5 });
      expect(decimalRes.status).toBe(400);
      expect(decimalRes.body.message).toBe('Value must be between 40 and 600 mg/dl.');

      const futureRes = await request(app)
        .post('/api/readings')
        .set('Authorization', `Bearer ${token}`)
        .send({ date: getTomorrowLocalISO(), slot: 'morning', value: 100 });
      expect(futureRes.status).toBe(400);
      expect(futureRes.body.message).toBe('Date cannot be in the future.');

      await request(app)
        .post('/api/readings')
        .set('Authorization', `Bearer ${token}`)
        .send({ date: '2026-10-15', slot: 'after_lunch', value: 140 });

      const dupRes = await request(app)
        .post('/api/readings')
        .set('Authorization', `Bearer ${token}`)
        .send({ date: '2026-10-15', slot: 'after_lunch', value: 145 });
      expect(dupRes.status).toBe(400);
      expect(dupRes.body.message).toBe('You already have an After lunch reading for this date.');

      await request(app)
        .post('/api/readings')
        .set('Authorization', `Bearer ${token}`)
        .send({ date: '2026-10-15', slot: 'morning', value: 95 });
      await request(app)
        .post('/api/readings')
        .set('Authorization', `Bearer ${token}`)
        .send({ date: '2026-10-15', slot: 'after_breakfast', value: 130 });
      await request(app)
        .post('/api/readings')
        .set('Authorization', `Bearer ${token}`)
        .send({ date: '2026-10-15', slot: 'after_dinner', value: 125 });

      const max4Res = await request(app)
        .post('/api/readings')
        .set('Authorization', `Bearer ${token}`)
        .send({ date: '2026-10-15', slot: 'morning', value: 105 });
      expect(max4Res.status).toBe(400);
      expect(max4Res.body.message).toBe('You can add only 4 readings per day.');
    });

    test('updates and deletes readings, ignoring the edited row on update', async () => {
      const slots = [
        { slot: 'morning', value: 95 },
        { slot: 'after_breakfast', value: 130 },
        { slot: 'after_lunch', value: 140 },
        { slot: 'after_dinner', value: 125 },
      ];
      let targetId;
      for (const s of slots) {
        const res = await request(app)
          .post('/api/readings')
          .set('Authorization', `Bearer ${token}`)
          .send({ date: '2026-10-15', ...s });
        if (s.slot === 'after_lunch') targetId = res.body.reading.id;
      }

      const updateRes = await request(app)
        .put(`/api/readings/${targetId}`)
        .set('Authorization', `Bearer ${token}`)
        .send({ date: '2026-10-15', slot: 'after_lunch', value: 155 });
      expect(updateRes.status).toBe(200);
      expect(updateRes.body.reading.value).toBe(155);

      const deleteRes = await request(app)
        .delete(`/api/readings/${targetId}`)
        .set('Authorization', `Bearer ${token}`);
      expect(deleteRes.status).toBe(200);

      const listRes = await request(app)
        .get('/api/readings')
        .set('Authorization', `Bearer ${token}`);
      expect(listRes.body.readings).toHaveLength(3);
    });
  });

  describe('Reports and pagination', () => {
    let token;

    beforeEach(async () => {
      const reg = await registerUser('Report Patient', 'report@sweety.app');
      token = reg.body.token;
    });

    test('computes daily, monthToDate, and previousMonth stats and 2026-10-15 ranges', async () => {
      const seedRows = [
        // Previous month: Sep 2026 (values: 90, 150 -> avg 120.0)
        { date: '2026-09-05', slot: 'morning', value: 90 },
        { date: '2026-09-20', slot: 'after_dinner', value: 150 },
        // Earlier in Oct 2026: Oct 10 (value 100)
        { date: '2026-10-10', slot: 'morning', value: 100 },
        // Selected day: Oct 15 (inserted out of slot order to verify slot ordering)
        { date: '2026-10-15', slot: 'after_dinner', value: 131 },
        { date: '2026-10-15', slot: 'morning', value: 95 },
        { date: '2026-10-15', slot: 'after_lunch', value: 145 },
        // Oct 16 should NOT be included in 2026-10-15 monthToDate
        { date: '2026-10-16', slot: 'morning', value: 250 },
      ];

      for (const row of seedRows) {
        const res = await request(app)
          .post('/api/readings')
          .set('Authorization', `Bearer ${token}`)
          .send(row);
        expect(res.status).toBe(201);
      }

      const reportRes = await request(app)
        .get('/api/reports?date=2026-10-15')
        .set('Authorization', `Bearer ${token}`);

      expect(reportRes.status).toBe(200);
      expect(reportRes.body.daily).toMatchObject({
        from: '2026-10-15',
        to: '2026-10-15',
        highest: 145,
        lowest: 95,
        average: 123.7,
        count: 3,
      });
      expect(reportRes.body.daily.readings.map((r) => r.slot)).toEqual([
        'morning',
        'after_lunch',
        'after_dinner',
      ]);

      expect(reportRes.body.monthToDate).toEqual({
        from: '2026-10-01',
        to: '2026-10-15',
        highest: 145,
        lowest: 95,
        average: 117.8,
        count: 4,
      });

      expect(reportRes.body.previousMonth).toEqual({
        from: '2026-09-01',
        to: '2026-09-30',
        highest: 150,
        lowest: 90,
        average: 120,
        count: 2,
      });

      const emptyReport = await request(app)
        .get('/api/reports?date=2025-05-10')
        .set('Authorization', `Bearer ${token}`);
      expect(emptyReport.status).toBe(200);
      expect(emptyReport.body.daily).toMatchObject({
        from: '2025-05-10',
        to: '2025-05-10',
        highest: null,
        lowest: null,
        average: null,
        count: 0,
        readings: [],
      });
    });

    test('paginates GET /api/readings cleanly', async () => {
      const days = ['2026-10-01', '2026-10-02', '2026-10-03', '2026-10-04', '2026-10-05', '2026-10-06'];
      for (let i = 0; i < days.length; i += 1) {
        await request(app)
          .post('/api/readings')
          .set('Authorization', `Bearer ${token}`)
          .send({ date: days[i], slot: 'morning', value: 100 + i });
      }

      const page1 = await request(app)
        .get('/api/readings?page=1&limit=4')
        .set('Authorization', `Bearer ${token}`);
      expect(page1.status).toBe(200);
      expect(page1.body.readings).toHaveLength(4);
      expect(page1.body.pagination).toEqual({
        page: 1,
        limit: 4,
        total: 6,
        totalPages: 2,
      });

      const page2 = await request(app)
        .get('/api/readings?page=2&limit=4')
        .set('Authorization', `Bearer ${token}`);
      expect(page2.status).toBe(200);
      expect(page2.body.readings).toHaveLength(2);
      expect(page2.body.pagination).toEqual({
        page: 2,
        limit: 4,
        total: 6,
        totalPages: 2,
      });
    });
  });
});
