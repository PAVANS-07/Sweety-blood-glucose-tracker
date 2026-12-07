const express = require('express');
const { requireAuth } = require('../middleware/auth');
const { getLocalTodayISO, isValidISODate } = require('../utils/dates');
const { getUserReport } = require('../services/reportService');

const router = express.Router();

router.use(requireAuth);

router.get('/', async (req, res, next) => {
  try {
    const date = typeof req.query.date === 'string' && req.query.date.trim()
      ? req.query.date.trim()
      : getLocalTodayISO();

    if (!isValidISODate(date)) {
      return res.status(400).json({ message: 'Please enter a valid date.' });
    }

    const { report, cacheStatus } = await getUserReport(req.user.id, date);
    res.set('X-Cache', cacheStatus);
    return res.status(200).json(report);
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
