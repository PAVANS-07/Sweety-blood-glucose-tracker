import { useCallback, useEffect, useState } from 'react';
import { api } from '../api/client';
import ReadingForm from '../components/ReadingForm';
import { SlotIcon } from '../components/Icons';
import { formatDisplayDate } from '../utils/dates';
import { getGlucoseStatus } from '../utils/validation';

export default function ReadingsPage() {
  const [readings, setReadings] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, limit: 20, total: 0, totalPages: 0 });
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [editingReading, setEditingReading] = useState(null);

  const loadReadings = useCallback(async (targetPage) => {
    setLoading(true);
    setError('');
    try {
      const data = await api.getReadings({ page: targetPage, limit: 20 });
      setReadings(data.readings);
      setPagination(data.pagination);
    } catch (err) {
      setError(err.message || 'Failed to load readings.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadReadings(page);
  }, [page, loadReadings]);

  async function handleUpdate(payload) {
    setSuccessMsg('');
    await api.updateReading(editingReading.id, payload);
    setEditingReading(null);
    setSuccessMsg('Reading updated.');
    await loadReadings(page);
  }

  async function handleDelete(id) {
    if (!window.confirm('Delete this glucose reading?')) return;
    setError('');
    setSuccessMsg('');
    try {
      await api.deleteReading(id);
      setSuccessMsg('Reading deleted.');
      const nextPage = readings.length === 1 && page > 1 ? page - 1 : page;
      if (nextPage !== page) {
        setPage(nextPage);
      } else {
        await loadReadings(nextPage);
      }
    } catch (err) {
      setError(err.message || 'Could not delete reading.');
    }
  }

  return (
    <div className="stack-lg">
      <div className="page-header">
        <div>
          <h1 className="page-title">All Readings</h1>
          <p className="page-subtitle">
            Browse, edit, or remove your recorded blood glucose entries.
          </p>
        </div>

        <span className="progress-pill tabular">
          {pagination.total} total reading{pagination.total === 1 ? '' : 's'}
        </span>
      </div>

      {error && (
        <div className="alert alert-error" role="alert">
          {error}
        </div>
      )}
      {successMsg && (
        <div className="alert alert-success" role="status">
          {successMsg}
        </div>
      )}

      <section className="card">
        {loading ? (
          <div className="empty-state">Loading readings...</div>
        ) : readings.length === 0 ? (
          <div className="empty-state">
            No readings recorded yet. Head to the Dashboard to log your first reading.
          </div>
        ) : (
          <>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Time slot</th>
                    <th>Glucose</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {readings.map((r) => {
                    const status = getGlucoseStatus(r.value);
                    return (
                      <tr key={r.id}>
                        <td className="tabular">{formatDisplayDate(r.date)}</td>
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
                        <td>
                          <div className="btn-row">
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() => setEditingReading(r)}
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              className="btn btn-danger btn-sm"
                              onClick={() => handleDelete(r.id)}
                            >
                              Delete
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="pagination-bar">
              <span className="range-label tabular">
                Page {pagination.page} of {Math.max(1, pagination.totalPages)} • {pagination.total}{' '}
                total reading{pagination.total === 1 ? '' : 's'}
              </span>
              <div className="btn-row">
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  disabled={pagination.page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  Previous
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  disabled={pagination.page >= pagination.totalPages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next
                </button>
              </div>
            </div>
          </>
        )}
      </section>

      {editingReading && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Edit reading">
          <div className="card modal-card">
            <div className="card-header">
              <h2 className="card-title">Edit reading</h2>
            </div>
            <ReadingForm
              initialValues={editingReading}
              existingReadings={readings}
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
