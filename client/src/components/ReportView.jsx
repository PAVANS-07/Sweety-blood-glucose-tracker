import { useMemo } from 'react';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ReferenceArea,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { SlotIcon } from './Icons';
import { formatDisplayDate, formatRange } from '../utils/dates';
import { getGlucoseStatus } from '../utils/validation';

function SummaryCard({ title, summary, accentClass = '' }) {
  const hasData = summary && summary.count > 0;
  const formattedAvg =
    summary?.average !== null && summary?.average !== undefined
      ? Number(summary.average).toFixed(1)
      : '—';

  return (
    <div className={`card report-card ${accentClass}`}>
      <div className="card-header" style={{ marginBottom: '0.25rem' }}>
        <h2 className="card-title">{title}</h2>
        <span className="badge badge-neutral tabular">
          {summary?.count ?? 0} log{summary?.count === 1 ? '' : 's'}
        </span>
      </div>
      <div className="range-label">{formatRange(summary?.from, summary?.to)}</div>

      {!hasData ? (
        <div className="empty-state" style={{ padding: '1.5rem 0.5rem' }}>
          No readings recorded in this range.
        </div>
      ) : (
        <>
          <div className="report-hero">
            <div className="report-hero-label">Average Glucose</div>
            <div className="report-hero-value tabular">
              {formattedAvg} <span className="slot-unit">mg/dl</span>
            </div>
          </div>

          <div className="stat-row-3">
            <div className="stat-box">
              <div className="stat-label">Highest</div>
              <div className="stat-value tabular">
                {summary.highest}
                <span className="stat-unit">mg/dl</span>
              </div>
            </div>
            <div className="stat-box">
              <div className="stat-label">Lowest</div>
              <div className="stat-value tabular">
                {summary.lowest}
                <span className="stat-unit">mg/dl</span>
              </div>
            </div>
            <div className="stat-box">
              <div className="stat-label">Readings</div>
              <div className="stat-value tabular">
                {summary.count}
                <span className="stat-unit">logged</span>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

export default function ReportView({ report, monthlyReadings, selectedDate }) {
  const selectedMonth = selectedDate.slice(0, 7);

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

  if (!report) return null;

  return (
    <div className="stack-lg">
      <div className="grid-3">
        <SummaryCard title="Daily" summary={report.daily} />
        <SummaryCard title="Month-to-date" summary={report.monthToDate} accentClass="accent-mtd" />
        <SummaryCard
          title="Previous month"
          summary={report.previousMonth}
          accentClass="accent-prev"
        />
      </div>

      <section className="card">
        <div className="card-header">
          <h2 className="card-title">
            Readings on {formatDisplayDate(report.date)} (slot order)
          </h2>
          <span className="badge badge-neutral tabular">
            {report.daily.readings.length} / 4 slots
          </span>
        </div>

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
                      <td>
                        <span className="slot-name-wrap">
                          <span className="slot-icon">
                            <SlotIcon slot={r.slot} size={15} />
                          </span>
                          <span>{r.slotLabel}</span>
                        </span>
                      </td>
                      <td className="tabular">
                        <strong>{r.value}</strong> <span className="range-label">mg/dl</span>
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
        <div className="card-header">
          <h2 className="card-title">Monthly trend ({selectedMonth})</h2>
          <span className="badge badge-normal">Target band: 70–140 mg/dl</span>
        </div>

        {chartData.length === 0 ? (
          <div className="empty-state">
            No readings recorded in {selectedMonth} to chart yet.
          </div>
        ) : (
          <div className="chart-container">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chartData} margin={{ top: 12, right: 20, left: 12, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e4eae6" />
                <ReferenceArea y1={70} y2={140} fill="#166c45" fillOpacity={0.07} />
                <ReferenceLine y={140} stroke="#166c45" strokeDasharray="4 4" strokeOpacity={0.5} />
                <XAxis
                  dataKey="label"
                  stroke="#667771"
                  tickLine={false}
                  axisLine={{ stroke: '#d6ded9' }}
                />
                <YAxis
                  domain={[40, 'auto']}
                  stroke="#667771"
                  unit=" mg/dl"
                  width={88}
                  tick={{ fontSize: 12 }}
                  tickLine={false}
                  axisLine={false}
                />
                <Tooltip
                  contentStyle={{
                    borderRadius: '10px',
                    border: '1px solid #e1e7e4',
                    boxShadow: '0 8px 20px rgba(22,34,31,0.08)',
                    fontSize: '0.86rem',
                  }}
                />
                <Legend />
                <Line
                  type="monotone"
                  dataKey="morning"
                  name="Morning (fasting)"
                  stroke="#0f6b63"
                  strokeWidth={2.5}
                  connectNulls
                  dot={{ r: 4, strokeWidth: 2 }}
                  activeDot={{ r: 6 }}
                />
                <Line
                  type="monotone"
                  dataKey="after_breakfast"
                  name="After breakfast"
                  stroke="#c26a3d"
                  strokeWidth={2.5}
                  connectNulls
                  dot={{ r: 4, strokeWidth: 2 }}
                  activeDot={{ r: 6 }}
                />
                <Line
                  type="monotone"
                  dataKey="after_lunch"
                  name="After lunch"
                  stroke="#2f6f9f"
                  strokeWidth={2.5}
                  connectNulls
                  dot={{ r: 4, strokeWidth: 2 }}
                  activeDot={{ r: 6 }}
                />
                <Line
                  type="monotone"
                  dataKey="after_dinner"
                  name="After dinner"
                  stroke="#7b558c"
                  strokeWidth={2.5}
                  connectNulls
                  dot={{ r: 4, strokeWidth: 2 }}
                  activeDot={{ r: 6 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}
      </section>
    </div>
  );
}
