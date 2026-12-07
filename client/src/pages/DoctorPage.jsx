import { useCallback, useEffect, useState } from 'react';
import { api } from '../api/client';
import ReportView from '../components/ReportView';
import { formatDisplayDate, getLocalTodayISO } from '../utils/dates';

function getInitials(name) {
  if (!name) return 'P';
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');
}

export default function DoctorPage() {
  const [patients, setPatients] = useState([]);
  const [selectedPatientId, setSelectedPatientId] = useState(null);
  const [selectedDate, setSelectedDate] = useState(() => getLocalTodayISO());
  const [report, setReport] = useState(null);
  const [monthlyReadings, setMonthlyReadings] = useState([]);
  const [loadingPatients, setLoadingPatients] = useState(true);
  const [loadingReport, setLoadingReport] = useState(false);
  const [assignEmail, setAssignEmail] = useState('');
  const [assignError, setAssignError] = useState('');
  const [assignSuccess, setAssignSuccess] = useState('');
  const [reportError, setReportError] = useState('');

  const selectedMonth = selectedDate.slice(0, 7);

  const loadPatients = useCallback(async () => {
    setLoadingPatients(true);
    try {
      const data = await api.getDoctorPatients();
      setPatients(data.patients);
      if (data.patients.length > 0) {
        setSelectedPatientId((prev) =>
          prev && data.patients.some((p) => p.id === prev) ? prev : data.patients[0].id
        );
      } else {
        setSelectedPatientId(null);
      }
    } catch (err) {
      setReportError(err.message || 'Could not load assigned patients.');
    } finally {
      setLoadingPatients(false);
    }
  }, []);

  useEffect(() => {
    loadPatients();
  }, [loadPatients]);

  useEffect(() => {
    if (!selectedPatientId) {
      setReport(null);
      setMonthlyReadings([]);
      return;
    }

    let cancelled = false;
    setLoadingReport(true);
    setReportError('');

    Promise.all([
      api.getPatientReport(selectedPatientId, selectedDate),
      api.getPatientReadings(selectedPatientId, { month: selectedMonth, limit: 100 }),
    ])
      .then(([reportData, readingsData]) => {
        if (!cancelled) {
          setReport(reportData);
          setMonthlyReadings(readingsData.readings);
        }
      })
      .catch((err) => {
        if (!cancelled) setReportError(err.message || 'Could not load patient report.');
      })
      .finally(() => {
        if (!cancelled) setLoadingReport(false);
      });

    return () => {
      cancelled = true;
    };
  }, [selectedPatientId, selectedDate, selectedMonth]);

  async function handleAssign(e) {
    e.preventDefault();
    setAssignError('');
    setAssignSuccess('');

    if (!assignEmail.trim()) {
      setAssignError('Please enter a patient email.');
      return;
    }

    try {
      const data = await api.assignPatient(assignEmail.trim());
      setAssignSuccess(`Assigned ${data.patient.name} (${data.patient.email}).`);
      setAssignEmail('');
      await loadPatients();
      setSelectedPatientId(data.patient.id);
    } catch (err) {
      setAssignError(err.message || 'Could not assign patient.');
    }
  }

  async function handleUnassign(patientId) {
    setAssignError('');
    setAssignSuccess('');
    try {
      await api.unassignPatient(patientId);
      await loadPatients();
    } catch (err) {
      setAssignError(err.message || 'Could not unassign patient.');
    }
  }

  const activePatient = patients.find((p) => p.id === selectedPatientId);

  return (
    <div className="stack-lg">
      <div className="page-header">
        <div>
          <h1 className="page-title">Doctor Portal</h1>
          <p className="page-subtitle">
            Review daily, month-to-date, and previous-month reports for assigned patients.
          </p>
        </div>

        <div className="inline-picker">
          <label className="form-label" htmlFor="doctor-report-date" style={{ marginBottom: 0 }}>
            Report date
          </label>
          <input
            id="doctor-report-date"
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

      <div className="grid-2">
        <aside className="stack-lg">
          <section className="card">
            <div className="card-header">
              <h2 className="card-title">Assigned patients</h2>
              <span className="badge badge-neutral tabular">{patients.length}</span>
            </div>

            {loadingPatients ? (
              <p className="slot-empty">Loading patients...</p>
            ) : patients.length === 0 ? (
              <p className="slot-empty">No patients assigned yet.</p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.7rem' }}>
                {patients.map((p) => {
                  const active = p.id === selectedPatientId;
                  return (
                    <div
                      key={p.id}
                      className={`patient-item${active ? ' active' : ''}`}
                      onClick={() => setSelectedPatientId(p.id)}
                    >
                      <div className="slot-header">
                        <span className="slot-name-wrap">
                          <span className="user-avatar" aria-hidden="true">
                            {getInitials(p.name)}
                          </span>
                          <span>
                            <strong style={{ display: 'block', lineHeight: 1.2 }}>{p.name}</strong>
                            <span className="range-label">{p.email}</span>
                          </span>
                        </span>
                        <span className="badge badge-normal tabular">{p.reading_count} logs</span>
                      </div>

                      <div className="range-label">
                        {p.latest_reading_date
                          ? `Last check: ${formatDisplayDate(p.latest_reading_date)}`
                          : 'No logs yet'}
                      </div>

                      <div className="btn-row">
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedPatientId(p.id);
                          }}
                        >
                          View report
                        </button>
                        <button
                          type="button"
                          className="btn btn-danger btn-sm"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleUnassign(p.id);
                          }}
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          <section className="card">
            <h2 className="card-title">Assign a patient</h2>
            {assignError && (
              <div className="alert alert-error" role="alert">
                {assignError}
              </div>
            )}
            {assignSuccess && (
              <div className="alert alert-success" role="status">
                {assignSuccess}
              </div>
            )}
            <form onSubmit={handleAssign} noValidate>
              <div className="form-group">
                <label className="form-label" htmlFor="assign-patient-email">
                  Patient email
                </label>
                <input
                  id="assign-patient-email"
                  type="email"
                  className="form-input"
                  placeholder="demo@sweety.app"
                  value={assignEmail}
                  onChange={(e) => setAssignEmail(e.target.value)}
                />
              </div>
              <button type="submit" className="btn btn-primary" style={{ width: '100%' }}>
                Assign patient
              </button>
            </form>
          </section>
        </aside>

        <section className="stack-lg">
          {reportError && (
            <div className="alert alert-error" role="alert">
              {reportError}
            </div>
          )}

          {!activePatient ? (
            <div className="card empty-state">
              Select or assign a patient to view their glucose reports.
            </div>
          ) : loadingReport || !report ? (
            <div className="card empty-state">
              Loading report for {activePatient.name}...
            </div>
          ) : (
            <>
              <div className="card">
                <div className="slot-header">
                  <span className="slot-name-wrap" style={{ gap: '0.75rem' }}>
                    <span
                      className="user-avatar"
                      style={{ width: '40px', height: '40px', fontSize: '0.92rem' }}
                      aria-hidden="true"
                    >
                      {getInitials(activePatient.name)}
                    </span>
                    <div>
                      <h2 className="card-title" style={{ marginBottom: '0.15rem' }}>
                        {activePatient.name}
                      </h2>
                      <div className="range-label">
                        {activePatient.email} • Report anchored to {formatDisplayDate(selectedDate)}
                      </div>
                    </div>
                  </span>
                  <span className="badge badge-normal">Assigned Patient</span>
                </div>
              </div>
              <ReportView
                report={report}
                monthlyReadings={monthlyReadings}
                selectedDate={selectedDate}
              />
            </>
          )}
        </section>
      </div>
    </div>
  );
}
