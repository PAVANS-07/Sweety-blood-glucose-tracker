const express = require('express');
const { getPool } = require('../db/pool');
const { requireAuth } = require('../middleware/auth');
const { validateReadingInput } = require('../utils/validation');
const { getSlotLabel, formatDuplicateSlotMessage } = require('../utils/slots');
const { isValidISODate } = require('../utils/dates');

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

function formatReading(row) {
  return {
    id: row.id,
    user_id: row.user_id,
    date: row.date,
    slot: row.slot,
    slotLabel: getSlotLabel(row.slot),
    value: Number(row.value),
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

router.use(requireAuth);

router.get('/', async (req, res, next) => {
  try {
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 20));
    const offset = (page - 1) * limit;

    const conditions = ['user_id = $1'];
    const params = [req.user.id];

    if (req.query.date) {
      if (!isValidISODate(req.query.date)) {
        return res.status(400).json({ message: 'Please enter a valid date.' });
      }
      params.push(req.query.date);
      conditions.push(`reading_date = $${params.length}`);
    } else if (req.query.month) {
      if (!/^\d{4}-\d{2}$/.test(req.query.month)) {
        return res.status(400).json({ message: 'Please enter a valid month (YYYY-MM).' });
      }
      const [y, m] = req.query.month.split('-').map(Number);
      if (m < 1 || m > 12) {
        return res.status(400).json({ message: 'Please enter a valid month (YYYY-MM).' });
      }
      const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
      const from = `${req.query.month}-01`;
      const to = `${req.query.month}-${String(lastDay).padStart(2, '0')}`;
      params.push(from, to);
      conditions.push(`reading_date >= $${params.length - 1} AND reading_date <= $${params.length}`);
    }

    const whereClause = conditions.join(' AND ');
    const pool = getPool();

    const countResult = await pool.query(
      `SELECT COUNT(*)::int AS total FROM readings WHERE ${whereClause}`,
      params
    );
    const total = countResult.rows[0].total;

    const listParams = [...params, limit, offset];
    const listResult = await pool.query(
      `SELECT id, user_id, TO_CHAR(reading_date, 'YYYY-MM-DD') AS date, slot, value, created_at, updated_at
       FROM readings
       WHERE ${whereClause}
       ORDER BY reading_date DESC, ${SLOT_ORDER_SQL} ASC, id DESC
       LIMIT $${listParams.length - 1} OFFSET $${listParams.length}`,
      listParams
    );

    return res.status(200).json({
      readings: listResult.rows.map(formatReading),
      pagination: {
        page,
        limit,
        total,
        totalPages: total === 0 ? 0 : Math.ceil(total / limit),
      },
    });
  } catch (err) {
    return next(err);
  }
});

router.post('/', async (req, res, next) => {
  try {
    const validated = validateReadingInput(req.body || {});
    if (validated.error) {
      return res.status(400).json({ message: validated.error });
    }

    const { date, slot, value } = validated;
    const pool = getPool();

    const countResult = await pool.query(
      `SELECT COUNT(*)::int AS count
       FROM readings
       WHERE user_id = $1 AND reading_date = $2`,
      [req.user.id, date]
    );
    if (countResult.rows[0].count >= 4) {
      return res.status(400).json({ message: 'You can add only 4 readings per day.' });
    }

    const dupResult = await pool.query(
      `SELECT id
       FROM readings
       WHERE user_id = $1 AND reading_date = $2 AND slot = $3`,
      [req.user.id, date, slot]
    );
    if (dupResult.rows.length > 0) {
      return res.status(400).json({ message: formatDuplicateSlotMessage(slot) });
    }

    const insertResult = await pool.query(
      `INSERT INTO readings (user_id, reading_date, slot, value)
       VALUES ($1, $2, $3, $4)
       RETURNING id, user_id, TO_CHAR(reading_date, 'YYYY-MM-DD') AS date, slot, value, created_at, updated_at`,
      [req.user.id, date, slot, value]
    );

    return res.status(201).json({ reading: formatReading(insertResult.rows[0]) });
  } catch (err) {
    if (err.code === '23505') {
      return res.status(400).json({ message: formatDuplicateSlotMessage(req.body?.slot) });
    }
    return next(err);
  }
});

router.put('/:id', async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ message: 'Invalid reading ID.' });
    }

    const pool = getPool();
    const existingResult = await pool.query(
      `SELECT id FROM readings WHERE id = $1 AND user_id = $2`,
      [id, req.user.id]
    );
    if (existingResult.rows.length === 0) {
      return res.status(404).json({ message: 'Reading not found.' });
    }

    const validated = validateReadingInput(req.body || {});
    if (validated.error) {
      return res.status(400).json({ message: validated.error });
    }

    const { date, slot, value } = validated;

    const countResult = await pool.query(
      `SELECT COUNT(*)::int AS count
       FROM readings
       WHERE user_id = $1 AND reading_date = $2 AND id <> $3`,
      [req.user.id, date, id]
    );
    if (countResult.rows[0].count >= 4) {
      return res.status(400).json({ message: 'You can add only 4 readings per day.' });
    }

    const dupResult = await pool.query(
      `SELECT id
       FROM readings
       WHERE user_id = $1 AND reading_date = $2 AND slot = $3 AND id <> $4`,
      [req.user.id, date, slot, id]
    );
    if (dupResult.rows.length > 0) {
      return res.status(400).json({ message: formatDuplicateSlotMessage(slot) });
    }

    const updateResult = await pool.query(
      `UPDATE readings
       SET reading_date = $1, slot = $2, value = $3, updated_at = NOW()
       WHERE id = $4 AND user_id = $5
       RETURNING id, user_id, TO_CHAR(reading_date, 'YYYY-MM-DD') AS date, slot, value, created_at, updated_at`,
      [date, slot, value, id, req.user.id]
    );

    return res.status(200).json({ reading: formatReading(updateResult.rows[0]) });
  } catch (err) {
    if (err.code === '23505') {
      return res.status(400).json({ message: formatDuplicateSlotMessage(req.body?.slot) });
    }
    return next(err);
  }
});

router.delete('/:id', async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ message: 'Invalid reading ID.' });
    }

    const pool = getPool();
    const deleteResult = await pool.query(
      `DELETE FROM readings
       WHERE id = $1 AND user_id = $2
       RETURNING id`,
      [id, req.user.id]
    );
    if (deleteResult.rows.length === 0) {
      return res.status(404).json({ message: 'Reading not found.' });
    }

    return res.status(200).json({ message: 'Reading deleted.', id });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
