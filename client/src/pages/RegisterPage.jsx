import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { ChartIcon, CheckShieldIcon, DropPulseIcon, UsersIcon } from '../components/Icons';

export default function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState('patient');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');

    if (!name.trim()) {
      setError('Please enter your name.');
      return;
    }
    if (!email.trim()) {
      setError('Please enter a valid email address.');
      return;
    }
    if (password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }

    setSubmitting(true);
    try {
      await register({ name, email, password, role });
      navigate(role === 'doctor' ? '/doctor' : '/');
    } catch (err) {
      setError(err.message || 'Could not create account.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="auth-split">
      <aside className="auth-hero">
        <div>
          <div className="brand" style={{ color: '#fff' }}>
            <span className="brand-mark" style={{ background: 'rgba(255,255,255,0.18)', boxShadow: 'none' }}>
              <DropPulseIcon size={20} />
            </span>
            <span className="brand-text">
              <span className="brand-title">Sweety</span>
              <span className="brand-sub" style={{ color: 'rgba(255,255,255,0.75)' }}>
                Clinical Glucose Log
              </span>
            </span>
          </div>

          <h2>Start your personal glucose journal.</h2>
          <p>
            Create a patient account to log your daily checks or a doctor account to monitor
            assigned patients.
          </p>
        </div>

        <ul className="auth-feature-list">
          <li className="auth-feature-item">
            <span className="auth-feature-icon">
              <CheckShieldIcon size={15} />
            </span>
            <span>Passwords encrypted with bcrypt; every reading is scoped to your account</span>
          </li>
          <li className="auth-feature-item">
            <span className="auth-feature-icon">
              <ChartIcon size={15} />
            </span>
            <span>Automatic averages rounded to 1 decimal across daily &amp; monthly ranges</span>
          </li>
          <li className="auth-feature-item">
            <span className="auth-feature-icon">
              <UsersIcon size={15} />
            </span>
            <span>Doctor accounts can assign patients by email and inspect monthly trends</span>
          </li>
        </ul>

        <div className="auth-target-box">
          <strong>4 structured slots per day:</strong> Morning (fasting), After breakfast, After
          lunch, and After dinner.
        </div>
      </aside>

      <div className="card auth-card">
        <div style={{ marginBottom: '1.35rem' }}>
          <h1 className="page-title" style={{ fontSize: '1.45rem' }}>
            Create your account
          </h1>
          <p className="page-subtitle">Your readings stay private to your personal log.</p>
        </div>

        {error && (
          <div className="alert alert-error" role="alert">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} noValidate>
          <div className="form-group">
            <label className="form-label" htmlFor="register-name">
              Full name
            </label>
            <input
              id="register-name"
              type="text"
              className="form-input"
              placeholder="Demo Patient"
              value={name}
              onChange={(e) => setName(e.target.value)}
              autoComplete="name"
            />
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="register-email">
              Email
            </label>
            <input
              id="register-email"
              type="email"
              className="form-input"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
            />
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="register-password">
              Password
            </label>
            <input
              id="register-password"
              type="password"
              className="form-input"
              placeholder="Minimum 8 characters"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="new-password"
            />
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="register-role">
              Account type
            </label>
            <select
              id="register-role"
              className="form-select"
              value={role}
              onChange={(e) => setRole(e.target.value)}
            >
              <option value="patient">Patient</option>
              <option value="doctor">Doctor</option>
            </select>
          </div>

          <button type="submit" className="btn btn-primary" style={{ width: '100%' }} disabled={submitting}>
            {submitting ? 'Creating account...' : 'Create account'}
          </button>
        </form>

        <p className="auth-footer">
          Already have an account? <Link to="/login">Sign in</Link>
        </p>
      </div>
    </div>
  );
}
