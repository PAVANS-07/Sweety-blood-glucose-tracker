import { useCallback, useEffect, useMemo, useState } from 'react';
import { api } from '../api/client';
import ReadingForm from '../components/ReadingForm';
import { ChartIcon, CheckShieldIcon, DropPulseIcon, SlotIcon } from '../components/Icons';
import { SLOTS } from '../utils/slots';
import { formatDisplayDate, getLocalTodayISO } from '../utils/dates';
import { getGlucoseStatus } from '../utils/validation';

function shiftISODate(dateStr, deltaDays) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d + deltaDays);
  return getLocalTodayISO(dt);
}

function getMeterPercent(value) {
  const pct = ((value - 40) / (260 - 40)) * 100;
  return Math.max(8, Math.min(100, Math.round(pct)));
}

function getStatusTone(value) {
  if (value < 70) return 'low';
  if (value <= 140) return 'normal';
  return 'high';
}

export default function DashboardPage() {
  const todayISO = getLocalTodayISO();
  const [selectedDate, setSelectedDate] = useState(todayISO);
  const [dayReadings, setDayReadings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [preferredSlot, setPreferredSlot] = useState(SLOTS[0].key);
  const [editingReading, setEditingReading] = useState(null);

  const loadDayReadings = useCallback(async (date) => {
    setLoading(true);
    setPageError('');
    try {
      const data = await api.getReadings({ date, limit: 10 });
      setDayReadings(data.readings);
      const used = new Set(data.readings.map((r) => r.slot));
      const firstOpen = SLOTS.find((s) => !used.has(s.key));
      if (firstOpen) {
        setPreferredSlot(firstOpen.key);
      }
    } catch (err) {
      setPageError(err.message || 'Failed to load readings.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDayReadings(selectedDate);
  }, [selectedDate, loadDayReadings]);

  async function handleCreate(payload) {
    setSuccessMsg('');
    await api.createReading(payload);
    setSuccessMsg('Reading saved.');
    if (payload.date === selectedDate) {
      await loadDayReadings(selectedDate);
    } else {
      setSelectedDate(payload.date);
    }
  }

  async function handleUpdate(payload) {
    setSuccessMsg('');
    await api.updateReading(editingReading.id, payload);
    setEditingReading(null);
    setSuccessMsg('Reading updated.');
    if (payload.date === selectedDate) {
      await loadDayReadings(selectedDate);
    } else {
      setSelectedDate(payload.date);
    }
  }

  async function handleDelete(id) {
    if (!window.confirm('Delete this glucose reading?')) return;
    setSuccessMsg('');
    setPageError('');
    try {
      await api.deleteReading(id);
      setSuccessMsg('Reading deleted.');
      await loadDayReadings(selectedDate);
    } catch (err) {
      setPageError(err.message || 'Could not delete reading.');
    }
  }

  const readingsBySlot = Object.fromEntries(dayReadings.map((r) => [r.slot, r]));

  const dayStats = useMemo(() => {
    if (dayReadings.length === 0) {
      return { average: '—', inRange: 0 };
    }
    const sum = dayReadings.reduce((acc, r) => acc + r.value, 0);
    const inRange = dayReadings.filter((r) => r.value >= 70 && r.value <= 140).length;
    return {
      average: `${(sum / dayReadings.length).toFixed(1)} mg/dl`,
      inRange,
    };
  }, [dayReadings]);

  return (
    <div className="stack-lg">
      <div className="page-header">
        <div>
          <h1 className="page-title">Daily Blood Glucose Log</h1>
          <p className="page-subtitle">
            Structured 4-slot tracking for {formatDisplayDate(selectedDate)}
          </p>
        </div>

        <div className="btn-row" style={{ alignItems: 'center' }}>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => setSelectedDate((d) => shiftISODate(d, -1))}
          >
            Prev day
          </button>

          <div className="inline-picker">
            <label className="form-label" htmlFor="dashboard-date" style={{ marginBottom: 0 }}>
              Day
            </label>
            <input
              id="dashboard-date"
              type="date"
              className="form-input"
              style={{ width: 'auto' }}
              value={selectedDate}
              max={todayISO}
              onChange={(e) => {
                if (e.target.value) setSelectedDate(e.target.value);
              }}
            />
          </div>

          <button
            type="button"
            className="btn btn-secondary btn-sm"
            disabled={selectedDate >= todayISO}
            onClick={() => setSelectedDate((d) => shiftISODate(d, 1))}
          >
            Next day
          </button>

          {selectedDate !== todayISO && (
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => setSelectedDate(todayISO)}
            >
              Today
            </button>
          )}
        </div>
      </div>

      <div className="kpi-strip">
        <div className="kpi-mini">
          <div>
            <div className="kpi-mini-label">Day Average</div>
            <div className="kpi-mini-value tabular">{dayStats.average}</div>
          </div>
          <div className="kpi-icon-box">
            <ChartIcon size={20} />
          </div>
        </div>
        <div className="kpi-mini">
          <div>
            <div className="kpi-mini-label">Slots Completed</div>
            <div className="kpi-mini-value tabular">{dayReadings.length} / 4</div>
          </div>
          <div className="kpi-icon-box">
            <DropPulseIcon size={20} />
          </div>
        </div>
        <div className="kpi-mini">
          <div>
            <div className="kpi-mini-label">In Target (70–140)</div>
            <div className="kpi-mini-value tabular">
              {dayStats.inRange} of {dayReadings.length}
            </div>
          </div>
          <div className="kpi-icon-box">
            <CheckShieldIcon size={20} />
          </div>
        </div>
      </div>

      {pageError && (
        <div className="alert alert-error" role="alert">
          {pageError}
        </div>
      )}
      {successMsg && (
        <div className="alert alert-success" role="status">
          {successMsg}
        </div>
      )}

      <div className="grid-2">
        <section className="card">
          <div className="card-header">
            <h2 className="card-title">Log a reading</h2>
            <span className="badge badge-neutral">40–600 mg/dl</span>
          </div>
          <ReadingForm
            defaultDate={selectedDate}
            defaultSlot={preferredSlot}
            existingReadings={dayReadings}
            onSubmit={handleCreate}
            submitLabel="Save reading"
          />
        </section>

        <section className="card">
          <div className="card-header">
            <h2 className="card-title">Slots for {formatDisplayDate(selectedDate)}</h2>
            <div className="progress-pill">
              <span className="progress-dots" aria-hidden="true">
                {SLOTS.map((s) => (
                  <span
                    key={s.key}
                    className={`progress-dot${readingsBySlot[s.key] ? ' active' : ''}`}
                  />
                ))}
              </span>
              <span className="tabular">{dayReadings.length} / 4 logged</span>
            </div>
          </div>

          {loading ? (
            <p className="slot-empty">Loading day readings...</p>
          ) : (
            <div className="slots-grid">
              {SLOTS.map((slot) => {
                const reading = readingsBySlot[slot.key];
                if (!reading) {
                  return (
                    <div key={slot.key} className="slot-card">
                      <div className="slot-header">
                        <span className="slot-name-wrap">
                          <span className="slot-icon">
                            <SlotIcon slot={slot.key} size={16} />
                          </span>
                          <span className="slot-name">{slot.label}</span>
                        </span>
                      </div>
                      <div className="slot-empty">No reading recorded yet.</div>
                      <div>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => setPreferredSlot(slot.key)}
                        >
                          Select slot
                        </button>
                      </div>
                    </div>
                  );
                }

                const status = getGlucoseStatus(reading.value);
                const tone = getStatusTone(reading.value);
                return (
                  <div key={slot.key} className="slot-card filled">
                    <div className="slot-header">
                      <span className="slot-name-wrap">
                        <span className="slot-icon">
                          <SlotIcon slot={slot.key} size={16} />
                        </span>
                        <span className="slot-name">{slot.label}</span>
                      </span>
                      <span className={`badge ${status.className}`}>{status.label}</span>
                    </div>

                    <div>
                      <div className="slot-value-row">
                        <span className="slot-value tabular">{reading.value}</span>
                        <span className="slot-unit">mg/dl</span>
                      </div>
                      <div className="range-meter" style={{ marginTop: '0.45rem' }}>
                        <div
                          className={`range-meter-fill ${tone}`}
                          style={{ width: `${getMeterPercent(reading.value)}%` }}
                        />
                      </div>
                    </div>

                    <div className="btn-row">
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => setEditingReading(reading)}
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        className="btn btn-danger btn-sm"
                        onClick={() => handleDelete(reading.id)}
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {editingReading && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Edit reading">
          <div className="card modal-card">
            <div className="card-header">
              <h2 className="card-title">Edit reading</h2>
            </div>
            <ReadingForm
              initialValues={editingReading}
              existingReadings={dayReadings}
              onSubmit={handleUpdate}
              onCancel={() => setEditingReading(null)}
              submitLabel="Update reading"
            />
          </div>
        </div>
      )}
    </div>
  );
}
