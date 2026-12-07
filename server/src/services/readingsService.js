const { getPool } = require('../db/pool');
const { getSlotLabel } = require('../utils/slots');
const { isValidISODate } = require('../utils/dates');
const { SLOT_ORDER_SQL } = require('./reportService');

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

async function queryReadingsForUser(userId, query = {}) {
  const page = Math.max(1, parseInt(query.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(query.limit, 10) || 20));
  const offset = (page - 1) * limit;

  const conditions = ['user_id = $1'];
  const params = [userId];

  if (query.date) {
    if (!isValidISODate(query.date)) {
      return { error: 'Please enter a valid date.' };
    }
    params.push(query.date);
    conditions.push(`reading_date = $${params.length}`);
  } else if (query.month) {
    if (!/^\d{4}-\d{2}$/.test(query.month)) {
      return { error: 'Please enter a valid month (YYYY-MM).' };
    }
    const [y, m] = query.month.split('-').map(Number);
    if (m < 1 || m > 12) {
      return { error: 'Please enter a valid month (YYYY-MM).' };
    }
    const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
    const from = `${query.month}-01`;
    const to = `${query.month}-${String(lastDay).padStart(2, '0')}`;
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

  return {
    readings: listResult.rows.map(formatReading),
    pagination: {
      page,
      limit,
      total,
      totalPages: total === 0 ? 0 : Math.ceil(total / limit),
    },
  };
}

module.exports = {
  formatReading,
  queryReadingsForUser,
};
