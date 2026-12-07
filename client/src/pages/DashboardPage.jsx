import { useCallback, useEffect, useState } from 'react';
import { api } from '../api/client';
import ReadingForm from '../components/ReadingForm';
import { SLOTS } from '../utils/slots';
import { formatDisplayDate, getLocalTodayISO } from '../utils/dates';
import { getGlucoseStatus } from '../utils/validation';

export default function DashboardPage() {
  const [selectedDate, setSelectedDate] = useState(() => getLocalTodayISO());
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

  return (
    <div className="stack-lg">
      <div className="page-header">
        <div>
          <h1 className="page-title">Daily Blood Glucose Log</h1>
          <p className="page-subtitle">
            Viewing 4 daily slots for {formatDisplayDate(selectedDate)}
          </p>
        </div>

        <div className="inline-picker">
          <label className="form-label" htmlFor="dashboard-date" style={{ marginBottom: 0 }}>
            Day:
          </label>
          <input
            id="dashboard-date"
            type="date"
            className="form-input"
            style={{ width: 'auto' }}
            value={selectedDate}
            max={getLocalTodayISO()}
            onChange={(e) => {
              if (e.target.value) setSelectedDate(e.target.value);
            }}
          />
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
          <h2 className="card-title">Log a reading</h2>
          <ReadingForm
            defaultDate={selectedDate}
            defaultSlot={preferredSlot}
            existingReadings={dayReadings}
            onSubmit={handleCreate}
            submitLabel="Save reading"
          />
        </section>

        <section className="card">
          <div className="slot-header" style={{ marginBottom: '1rem' }}>
            <h2 className="card-title" style={{ marginBottom: 0 }}>
              Slots for {formatDisplayDate(selectedDate)}
            </h2>
            <span className="range-label">{dayReadings.length} / 4 logged</span>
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
                        <span className="slot-name">{slot.label}</span>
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
                return (
                  <div key={slot.key} className="slot-card filled">
                    <div className="slot-header">
                      <span className="slot-name">{slot.label}</span>
                      <span className={`badge ${status.className}`}>{status.label}</span>
                    </div>

                    <div>
                      <span className="slot-value">{reading.value}</span>
                      <span className="slot-unit">mg/dl</span>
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
            <h2 className="card-title">Edit reading</h2>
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
