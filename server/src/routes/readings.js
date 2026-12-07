const express = require('express');
const { getPool } = require('../db/pool');
const { requireAuth } = require('../middleware/auth');
const { validateReadingInput } = require('../utils/validation');
const { formatDuplicateSlotMessage } = require('../utils/slots');
const { invalidateUserReportCache } = require('../services/cache');
const { formatReading, queryReadingsForUser } = require('../services/readingsService');

const router = express.Router();

router.use(requireAuth);

router.get('/', async (req, res, next) => {
  try {
    const result = await queryReadingsForUser(req.user.id, req.query);
    if (result.error) {
      return res.status(400).json({ message: result.error });
    }
    return res.status(200).json(result);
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

    await invalidateUserReportCache(req.user.id);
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

    await invalidateUserReportCache(req.user.id);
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

    await invalidateUserReportCache(req.user.id);
    return res.status(200).json({ message: 'Reading deleted.', id });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
