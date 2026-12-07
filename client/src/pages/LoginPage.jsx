import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { ChartIcon, CheckShieldIcon, DropPulseIcon, UsersIcon } from '../components/Icons';

export default function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const user = await login({ email, password });
      navigate(user?.role === 'doctor' ? '/doctor' : '/');
    } catch (err) {
      setError(err.message || 'Invalid email or password.');
    } finally {
      setSubmitting(false);
    }
  }

  function fillDemo(demoEmail) {
    setEmail(demoEmail);
    setPassword('password123');
    setError('');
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

          <h2>Calm, structured blood glucose tracking.</h2>
          <p>
            Log your four daily meal-time checks in seconds and turn them into clear daily,
            month-to-date, and monthly trend reports.
          </p>
        </div>

        <ul className="auth-feature-list">
          <li className="auth-feature-item">
            <span className="auth-feature-icon">
              <CheckShieldIcon size={15} />
            </span>
            <span>Private, user-scoped logs with strict clinical validation (40–600 mg/dl)</span>
          </li>
          <li className="auth-feature-item">
            <span className="auth-feature-icon">
              <ChartIcon size={15} />
            </span>
            <span>Daily, month-to-date, and previous-month summaries with Recharts trend lines</span>
          </li>
          <li className="auth-feature-item">
            <span className="auth-feature-icon">
              <UsersIcon size={15} />
            </span>
            <span>Dedicated Doctor Portal to review assigned patient progress</span>
          </li>
        </ul>

        <div className="auth-target-box">
          <strong>Reference range indicator:</strong> 70–140 mg/dl shown as In range across
          daily slot cards and monthly charts.
        </div>
      </aside>

      <div className="card auth-card">
        <div style={{ marginBottom: '1.35rem' }}>
          <h1 className="page-title" style={{ fontSize: '1.45rem' }}>
            Welcome back
          </h1>
          <p className="page-subtitle">Sign in to view your glucose dashboard or patient reports.</p>
        </div>

        {error && (
          <div className="alert alert-error" role="alert">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} noValidate>
          <div className="form-group">
            <label className="form-label" htmlFor="login-email">
              Email
            </label>
            <input
              id="login-email"
              type="email"
              className="form-input"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
            />
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="login-password">
              Password
            </label>
            <input
              id="login-password"
              type="password"
              className="form-input"
              placeholder="At least 8 characters"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
            />
          </div>

          <button type="submit" className="btn btn-primary" style={{ width: '100%' }} disabled={submitting}>
            {submitting ? 'Signing in...' : 'Sign in'}
          </button>
        </form>

        <div className="demo-box">
          <div className="demo-box-title">Quick-fill seeded accounts</div>
          <div className="btn-row">
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => fillDemo('demo@sweety.app')}
            >
              Demo Patient
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => fillDemo('doctor@sweety.app')}
            >
              Demo Doctor
            </button>
          </div>
        </div>

        <p className="auth-footer">
          New to Sweety? <Link to="/register">Create an account</Link>
        </p>
      </div>
    </div>
  );
}
