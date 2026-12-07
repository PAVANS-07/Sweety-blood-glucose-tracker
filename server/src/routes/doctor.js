const express = require('express');
const { getPool } = require('../db/pool');
const { requireAuth, requireRole } = require('../middleware/auth');
const { getLocalTodayISO, isValidISODate } = require('../utils/dates');
const { getUserReport } = require('../services/reportService');
const { queryReadingsForUser } = require('../services/readingsService');

const router = express.Router();

router.use(requireAuth, requireRole('doctor'));

async function getAssignedPatient(pool, doctorId, patientId) {
  const result = await pool.query(
    `SELECT u.id, u.name, u.email
     FROM doctor_patients dp
     JOIN users u ON u.id = dp.patient_id
     WHERE dp.doctor_id = $1 AND dp.patient_id = $2 AND u.role = 'patient'`,
    [doctorId, patientId]
  );
  return result.rows[0] || null;
}

router.get('/patients', async (req, res, next) => {
  try {
    const pool = getPool();
    const result = await pool.query(
      `SELECT
         u.id,
         u.name,
         u.email,
         dp.assigned_at,
         COUNT(r.id)::int AS reading_count,
         TO_CHAR(MAX(r.reading_date), 'YYYY-MM-DD') AS latest_reading_date
       FROM doctor_patients dp
       JOIN users u ON u.id = dp.patient_id
       LEFT JOIN readings r ON r.user_id = u.id
       WHERE dp.doctor_id = $1 AND u.role = 'patient'
       GROUP BY u.id, u.name, u.email, dp.assigned_at
       ORDER BY u.name ASC`,
      [req.user.id]
    );
    return res.status(200).json({ patients: result.rows });
  } catch (err) {
    return next(err);
  }
});

router.post('/patients', async (req, res, next) => {
  try {
    const rawEmail = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    if (!rawEmail) {
      return res.status(400).json({ message: 'Please enter a patient email.' });
    }

    const pool = getPool();
    const patientRes = await pool.query(
      `SELECT id, name, email, role FROM users WHERE email = $1`,
      [rawEmail]
    );
    if (patientRes.rows.length === 0 || patientRes.rows[0].role !== 'patient') {
      return res.status(404).json({ message: 'Patient account not found.' });
    }

    const patient = patientRes.rows[0];
    await pool.query(
      `INSERT INTO doctor_patients (doctor_id, patient_id)
       VALUES ($1, $2)
       ON CONFLICT (doctor_id, patient_id) DO NOTHING`,
      [req.user.id, patient.id]
    );

    return res.status(201).json({
      patient: { id: patient.id, name: patient.name, email: patient.email },
    });
  } catch (err) {
    return next(err);
  }
});

router.delete('/patients/:patientId', async (req, res, next) => {
  try {
    const patientId = Number(req.params.patientId);
    if (!Number.isInteger(patientId) || patientId <= 0) {
      return res.status(400).json({ message: 'Invalid patient ID.' });
    }

    const pool = getPool();
    const del = await pool.query(
      `DELETE FROM doctor_patients WHERE doctor_id = $1 AND patient_id = $2 RETURNING patient_id`,
      [req.user.id, patientId]
    );
    if (del.rows.length === 0) {
      return res.status(404).json({ message: 'Patient assignment not found.' });
    }
    return res.status(200).json({ message: 'Patient unassigned.', patientId });
  } catch (err) {
    return next(err);
  }
});

router.get('/patients/:patientId/reports', async (req, res, next) => {
  try {
    const patientId = Number(req.params.patientId);
    if (!Number.isInteger(patientId) || patientId <= 0) {
      return res.status(400).json({ message: 'Invalid patient ID.' });
    }

    const date = typeof req.query.date === 'string' && req.query.date.trim()
      ? req.query.date.trim()
      : getLocalTodayISO();
    if (!isValidISODate(date)) {
      return res.status(400).json({ message: 'Please enter a valid date.' });
    }

    const pool = getPool();
    const patient = await getAssignedPatient(pool, req.user.id, patientId);
    if (!patient) {
      return res.status(403).json({ message: 'You are not assigned to this patient.' });
    }

    const { report, cacheStatus } = await getUserReport(patient.id, date);
    res.set('X-Cache', cacheStatus);
    return res.status(200).json({ patient, ...report });
  } catch (err) {
    return next(err);
  }
});

router.get('/patients/:patientId/readings', async (req, res, next) => {
  try {
    const patientId = Number(req.params.patientId);
    if (!Number.isInteger(patientId) || patientId <= 0) {
      return res.status(400).json({ message: 'Invalid patient ID.' });
    }

    const pool = getPool();
    const patient = await getAssignedPatient(pool, req.user.id, patientId);
    if (!patient) {
      return res.status(403).json({ message: 'You are not assigned to this patient.' });
    }

    const result = await queryReadingsForUser(patient.id, req.query);
    if (result.error) {
      return res.status(400).json({ message: result.error });
    }
    return res.status(200).json({ patient, ...result });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
