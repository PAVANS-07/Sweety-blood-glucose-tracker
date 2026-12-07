import { useCallback, useEffect, useState } from 'react';
import { api } from '../api/client';
import ReportView from '../components/ReportView';
import { formatDisplayDate, getLocalTodayISO } from '../utils/dates';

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
        <ReportView
          report={report}
          monthlyReadings={monthlyReadings}
          selectedDate={selectedDate}
        />
      )}
    </div>
  );
}
