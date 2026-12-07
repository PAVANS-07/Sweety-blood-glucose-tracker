function pad2(n) {
  return String(n).padStart(2, '0');
}

function getLocalTodayISO(now = new Date()) {
  const year = now.getFullYear();
  const month = pad2(now.getMonth() + 1);
  const day = pad2(now.getDate());
  return `${year}-${month}-${day}`;
}

function isValidISODate(dateStr) {
  if (typeof dateStr !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    return false;
  }
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

function getReportRanges(dateStr) {
  const [year, month] = dateStr.split('-').map(Number);

  const monthStart = `${year}-${pad2(month)}-01`;

  let prevYear = year;
  let prevMonth = month - 1;
  if (prevMonth === 0) {
    prevMonth = 12;
    prevYear -= 1;
  }
  const prevLastDay = new Date(Date.UTC(prevYear, prevMonth, 0)).getUTCDate();
  const prevFrom = `${prevYear}-${pad2(prevMonth)}-01`;
  const prevTo = `${prevYear}-${pad2(prevMonth)}-${pad2(prevLastDay)}`;

  return {
    daily: { from: dateStr, to: dateStr },
    monthToDate: { from: monthStart, to: dateStr },
    previousMonth: { from: prevFrom, to: prevTo },
  };
}

module.exports = {
  getLocalTodayISO,
  isValidISODate,
  getReportRanges,
};
