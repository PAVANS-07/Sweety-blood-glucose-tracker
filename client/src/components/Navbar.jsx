import { NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function Navbar() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  function handleLogout() {
    logout();
    navigate('/login');
  }

  return (
    <header className="navbar">
      <div className="navbar-inner">
        <NavLink to="/" className="brand">
          <span className="brand-mark" aria-hidden="true">
            S
          </span>
          <span>Sweety</span>
        </NavLink>

        <nav className="nav-links" aria-label="Main navigation">
          {user?.role === 'doctor' ? (
            <NavLink to="/doctor" className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}>
              Patients
            </NavLink>
          ) : (
            <>
              <NavLink to="/" end className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}>
                Dashboard
              </NavLink>
              <NavLink to="/readings" className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}>
                Readings
              </NavLink>
              <NavLink to="/reports" className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}>
                Reports
              </NavLink>
            </>
          )}
        </nav>

        <div className="nav-user">
          {user?.role === 'doctor' && <span className="badge badge-normal">Doctor</span>}
          <span>{user?.name}</span>
          <button type="button" className="btn btn-secondary btn-sm" onClick={handleLogout}>
            Sign out
          </button>
        </div>
      </div>
    </header>
  );
}
