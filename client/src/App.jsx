import { BrowserRouter, Navigate, Outlet, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import Navbar from './components/Navbar';
import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import DashboardPage from './pages/DashboardPage';
import ReadingsPage from './pages/ReadingsPage';
import ReportsPage from './pages/ReportsPage';
import DoctorPage from './pages/DoctorPage';

function ProtectedLayout() {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="auth-wrapper">
        <div className="card">Loading your account...</div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  return (
    <div className="app-shell">
      <Navbar />
      <main className="main-container">
        <Outlet />
      </main>
    </div>
  );
}

function PublicOnlyRoute({ children }) {
  const { user, loading } = useAuth();
  if (loading) return null;
  if (user) return <Navigate to={user.role === 'doctor' ? '/doctor' : '/'} replace />;
  return children;
}

function PatientOnly({ children }) {
  const { user } = useAuth();
  if (user?.role === 'doctor') return <Navigate to="/doctor" replace />;
  return children;
}

function DoctorOnly({ children }) {
  const { user } = useAuth();
  if (user?.role !== 'doctor') return <Navigate to="/" replace />;
  return children;
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route
            path="/login"
            element={
              <PublicOnlyRoute>
                <LoginPage />
              </PublicOnlyRoute>
            }
          />
          <Route
            path="/register"
            element={
              <PublicOnlyRoute>
                <RegisterPage />
              </PublicOnlyRoute>
            }
          />
          <Route element={<ProtectedLayout />}>
            <Route
              path="/"
              element={
                <PatientOnly>
                  <DashboardPage />
                </PatientOnly>
              }
            />
            <Route
              path="/readings"
              element={
                <PatientOnly>
                  <ReadingsPage />
                </PatientOnly>
              }
            />
            <Route
              path="/reports"
              element={
                <PatientOnly>
                  <ReportsPage />
                </PatientOnly>
              }
            />
            <Route
              path="/doctor"
              element={
                <DoctorOnly>
                  <DoctorPage />
                </DoctorOnly>
              }
            />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
