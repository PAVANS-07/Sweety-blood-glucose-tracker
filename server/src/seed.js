const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../.env') });

const bcrypt = require('bcrypt');
const { getPool, initDb, closePool } = require('./db/pool');
const { getLocalTodayISO } = require('./utils/dates');

function pad2(n) {
  return String(n).padStart(2, '0');
}

function buildSeedReadings(now = new Date()) {
  const year = now.getFullYear();
  const month = now.getMonth() + 1;
  const day = now.getDate();

  let prevYear = year;
  let prevMonth = month - 1;
  if (prevMonth === 0) {
    prevMonth = 12;
    prevYear -= 1;
  }

  const prevPrefix = `${prevYear}-${pad2(prevMonth)}`;
  const currPrefix = `${year}-${pad2(month)}`;
  const todayISO = getLocalTodayISO(now);

  const readings = [
    // Previous month sample readings
    { date: `${prevPrefix}-03`, slot: 'morning', value: 102 },
    { date: `${prevPrefix}-03`, slot: 'after_breakfast', value: 138 },
    { date: `${prevPrefix}-03`, slot: 'after_lunch', value: 145 },
    { date: `${prevPrefix}-03`, slot: 'after_dinner', value: 132 },

    { date: `${prevPrefix}-09`, slot: 'morning', value: 96 },
    { date: `${prevPrefix}-09`, slot: 'after_lunch', value: 141 },
    { date: `${prevPrefix}-09`, slot: 'after_dinner', value: 128 },

    { date: `${prevPrefix}-15`, slot: 'morning', value: 99 },
    { date: `${prevPrefix}-15`, slot: 'after_breakfast', value: 134 },
    { date: `${prevPrefix}-15`, slot: 'after_lunch', value: 152 },
    { date: `${prevPrefix}-15`, slot: 'after_dinner', value: 136 },

    { date: `${prevPrefix}-22`, slot: 'morning', value: 94 },
    { date: `${prevPrefix}-22`, slot: 'after_breakfast', value: 129 },
    { date: `${prevPrefix}-22`, slot: 'after_dinner', value: 125 },

    { date: `${prevPrefix}-27`, slot: 'morning', value: 97 },
    { date: `${prevPrefix}-27`, slot: 'after_lunch', value: 139 },
  ];

  // Earlier days in the current month (never after today)
  const earlierDays = [1, 3, 5].filter((d) => d < day);
  earlierDays.forEach((d, idx) => {
    const date = `${currPrefix}-${pad2(d)}`;
    readings.push(
      { date, slot: 'morning', value: 95 + idx * 2 },
      { date, slot: 'after_breakfast', value: 132 + idx * 3 },
      { date, slot: 'after_lunch', value: 144 - idx * 2 },
      { date, slot: 'after_dinner', value: 128 + idx * 2 }
    );
  });

  // Today's readings (3 of 4 slots so daily report is populated and 1 slot stays free for testing)
  readings.push(
    { date: todayISO, slot: 'morning', value: 98 },
    { date: todayISO, slot: 'after_breakfast', value: 135 },
    { date: todayISO, slot: 'after_lunch', value: 142 }
  );

  return readings;
}

async function seed() {
  await initDb();
  const pool = getPool();

  const passwordHash = await bcrypt.hash('password123', 10);
  const userResult = await pool.query(
    `INSERT INTO users (name, email, password_hash, role)
     VALUES ($1, $2, $3, 'patient')
     ON CONFLICT (email) DO UPDATE
       SET name = EXCLUDED.name,
           password_hash = EXCLUDED.password_hash,
           role = 'patient'
     RETURNING id, name, email`,
    ['Demo Patient', 'demo@sweety.app', passwordHash]
  );

  const user = userResult.rows[0];
  await pool.query('DELETE FROM readings WHERE user_id = $1', [user.id]);

  const sampleReadings = buildSeedReadings();
  for (const item of sampleReadings) {
    await pool.query(
      `INSERT INTO readings (user_id, reading_date, slot, value)
       VALUES ($1, $2, $3, $4)`,
      [user.id, item.date, item.slot, item.value]
    );
  }

  const doctorResult = await pool.query(
    `INSERT INTO users (name, email, password_hash, role)
     VALUES ($1, $2, $3, 'doctor')
     ON CONFLICT (email) DO UPDATE
       SET name = EXCLUDED.name,
           password_hash = EXCLUDED.password_hash,
           role = 'doctor'
     RETURNING id, name, email`,
    ['Dr. Maya Lin', 'doctor@sweety.app', passwordHash]
  );
  const doctor = doctorResult.rows[0];

  await pool.query(
    `INSERT INTO doctor_patients (doctor_id, patient_id)
     VALUES ($1, $2)
     ON CONFLICT (doctor_id, patient_id) DO NOTHING`,
    [doctor.id, user.id]
  );

  console.log(
    `Seeded ${sampleReadings.length} readings for ${user.email} (${user.name}) and assigned to ${doctor.email} (${doctor.name}).`
  );
}

if (require.main === module) {
  seed()
    .then(() => closePool())
    .catch(async (err) => {
      console.error('Seed failed:', err.message);
      await closePool();
      process.exit(1);
    });
}

module.exports = { seed, buildSeedReadings };
