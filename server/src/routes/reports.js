const express = require('express');
const { getPool } = require('../db/pool');
const { requireAuth } = require('../middleware/auth');
const { getLocalTodayISO, isValidISODate, getReportRanges } = require('../utils/dates');
const { getSlotLabel } = require('../utils/slots');

const router = express.Router();

const SLOT_ORDER_SQL = `
  CASE slot
    WHEN 'morning' THEN 1
    WHEN 'after_breakfast' THEN 2
    WHEN 'after_lunch' THEN 3
    WHEN 'after_dinner' THEN 4
    ELSE 5
  END
`;

async function getRangeStats(pool, userId, { from, to }) {
  const result = await pool.query(
    `SELECT
       MAX(value)::int AS highest,
       MIN(value)::int AS lowest,
       ROUND(AVG(value)::numeric, 1) AS average,
       COUNT(*)::int AS count
     FROM readings
     WHERE user_id = $1 AND reading_date >= $2 AND reading_date <= $3`,
    [userId, from, to]
  );

  const row = result.rows[0];
  return {
    from,
    to,
    highest: row.highest,
    lowest: row.lowest,
    average: row.average === null ? null : Number(row.average),
    count: row.count,
  };
}

router.use(requireAuth);

router.get('/', async (req, res, next) => {
  try {
    const date = typeof req.query.date === 'string' && req.query.date.trim()
      ? req.query.date.trim()
      : getLocalTodayISO();

    if (!isValidISODate(date)) {
      return res.status(400).json({ message: 'Please enter a valid date.' });
    }

    const ranges = getReportRanges(date);
    const pool = getPool();

    const [dailyStats, monthToDateStats, previousMonthStats, dailyReadingsResult] = await Promise.all([
      getRangeStats(pool, req.user.id, ranges.daily),
      getRangeStats(pool, req.user.id, ranges.monthToDate),
      getRangeStats(pool, req.user.id, ranges.previousMonth),
      pool.query(
        `SELECT id, user_id, TO_CHAR(reading_date, 'YYYY-MM-DD') AS date, slot, value, created_at, updated_at
         FROM readings
         WHERE user_id = $1 AND reading_date = $2
         ORDER BY ${SLOT_ORDER_SQL} ASC`,
        [req.user.id, date]
      ),
    ]);

    const dailyReadings = dailyReadingsResult.rows.map((row) => ({
      id: row.id,
      user_id: row.user_id,
      date: row.date,
      slot: row.slot,
      slotLabel: getSlotLabel(row.slot),
      value: Number(row.value),
      created_at: row.created_at,
      updated_at: row.updated_at,
    }));

    return res.status(200).json({
      date,
      daily: {
        ...dailyStats,
        readings: dailyReadings,
      },
      monthToDate: monthToDateStats,
      previousMonth: previousMonthStats,
    });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
