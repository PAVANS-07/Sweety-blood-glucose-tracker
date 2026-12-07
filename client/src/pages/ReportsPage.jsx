import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { api } from '../api/client';
import { formatDisplayDate, formatRange, getLocalTodayISO } from '../utils/dates';
import { getGlucoseStatus } from '../utils/validation';

function SummaryCard({ title, summary }) {
  const hasData = summary && summary.count > 0;
  return (
    <div className="card">
      <h2 className="card-title" style={{ marginBottom: '0.2rem' }}>
        {title}
      </h2>
      <div className="range-label">{formatRange(summary?.from, summary?.to)}</div>

      {!hasData ? (
        <div className="empty-state" style={{ padding: '1.25rem 0.5rem' }}>
          No readings recorded in this range.
        </div>
      ) : (
        <div className="stat-grid">
          <div className="stat-box">
            <div className="stat-label">Average</div>
            <div className="stat-value">{summary.average} mg/dl</div>
          </div>
          <div className="stat-box">
            <div className="stat-label">Readings</div>
            <div className="stat-value">{summary.count}</div>
          </div>
          <div className="stat-box">
            <div className="stat-label">Highest</div>
            <div className="stat-value">{summary.highest} mg/dl</div>
          </div>
          <div className="stat-box">
            <div className="stat-label">Lowest</div>
            <div className="stat-value">{summary.lowest} mg/dl</div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function ReportsPage() {
  const [selectedDate, setSelectedDate] = useState(() => getLocalTodayISO());
  const [report, setReport] = useState(null);
  const [monthlyReadings, setMonthlyReadings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const selectedMonth = selectedDate.slice(0, 7);

  const loadReport = useCallback(async (date, month) => {
    setLoading(true);
    setError('');
    try {
      const [reportData, monthData] = await Promise.all([
        api.getReports(date),
        api.getReadings({ month, limit: 100 }),
      ]);
      setReport(reportData);
      setMonthlyReadings(monthData.readings);
    } catch (err) {
      setError(err.message || 'Failed to load reports.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadReport(selectedDate, selectedMonth);
  }, [selectedDate, selectedMonth, loadReport]);

  const chartData = useMemo(() => {
    const byDate = new Map();
    const sorted = [...monthlyReadings].sort((a, b) => a.date.localeCompare(b.date));

    for (const r of sorted) {
      if (!byDate.has(r.date)) {
        const [, m, d] = r.date.split('-');
        byDate.set(r.date, {
          date: r.date,
          label: `${Number(m)}/${Number(d)}`,
        });
      }
      byDate.get(r.date)[r.slot] = r.value;
    }

    return Array.from(byDate.values());
  }, [monthlyReadings]);

  return (
    <div className="stack-lg">
      <div className="page-header">
        <div>
          <h1 className="page-title">Glucose Reports</h1>
          <p className="page-subtitle">
            Daily, month-to-date, and previous-month summaries anchored to{' '}
            {formatDisplayDate(selectedDate)}.
          </p>
        </div>

        <div className="inline-picker">
          <label className="form-label" htmlFor="report-date" style={{ marginBottom: 0 }}>
            Report date:
          </label>
          <input
            id="report-date"
            type="date"
            className="form-input"
            style={{ width: 'auto' }}
            value={selectedDate}
            onChange={(e) => {
              if (e.target.value) setSelectedDate(e.target.value);
            }}
          />
        </div>
      </div>

      {error && (
        <div className="alert alert-error" role="alert">
          {error}
        </div>
      )}

      {loading || !report ? (
        <div className="card empty-state">Loading report summary...</div>
      ) : (
        <>
          <div className="grid-3">
            <SummaryCard title="Daily" summary={report.daily} />
            <SummaryCard title="Month-to-date" summary={report.monthToDate} />
            <SummaryCard title="Previous month" summary={report.previousMonth} />
          </div>

          <section className="card">
            <h2 className="card-title">
              Readings on {formatDisplayDate(report.date)} (slot order)
            </h2>
            {report.daily.readings.length === 0 ? (
              <div className="empty-state">
                No readings logged for {formatDisplayDate(report.date)}.
              </div>
            ) : (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Time slot</th>
                      <th>Glucose</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {report.daily.readings.map((r) => {
                      const status = getGlucoseStatus(r.value);
                      return (
                        <tr key={r.id}>
                          <td>{r.slotLabel}</td>
                          <td>
                            <strong>{r.value}</strong> mg/dl
                          </td>
                          <td>
                            <span className={`badge ${status.className}`}>{status.label}</span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className="card">
            <h2 className="card-title">Monthly trend ({selectedMonth})</h2>
            {chartData.length === 0 ? (
              <div className="empty-state">
                No readings recorded in {selectedMonth} to chart yet.
              </div>
            ) : (
              <div className="chart-container">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={chartData} margin={{ top: 10, right: 20, left: 0, bottom: 5 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e5ddd0" />
                    <XAxis dataKey="label" stroke="#616d68" />
                    <YAxis domain={[40, 'auto']} stroke="#616d68" unit=" mg/dl" width={78} />
                    <Tooltip />
                    <Legend />
                    <Line
                      type="monotone"
                      dataKey="morning"
                      name="Morning (fasting)"
                      stroke="#1f6f66"
                      strokeWidth={2}
                      connectNulls
                      dot={{ r: 4 }}
                    />
                    <Line
                      type="monotone"
                      dataKey="after_breakfast"
                      name="After breakfast"
                      stroke="#c26a3d"
                      strokeWidth={2}
                      connectNulls
                      dot={{ r: 4 }}
                    />
                    <Line
                      type="monotone"
                      dataKey="after_lunch"
                      name="After lunch"
                      stroke="#4e79a7"
                      strokeWidth={2}
                      connectNulls
                      dot={{ r: 4 }}
                    />
                    <Line
                      type="monotone"
                      dataKey="after_dinner"
                      name="After dinner"
                      stroke="#8c564b"
                      strokeWidth={2}
                      connectNulls
                      dot={{ r: 4 }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
