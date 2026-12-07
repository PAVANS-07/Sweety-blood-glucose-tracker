import { NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { ChartIcon, DropPulseIcon, GridIcon, ListIcon, UsersIcon } from './Icons';

function getInitials(name) {
  if (!name) return 'U';
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || '')
    .join('');
}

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
        <NavLink to={user?.role === 'doctor' ? '/doctor' : '/'} className="brand">
          <span className="brand-mark">
            <DropPulseIcon size={20} />
          </span>
          <span className="brand-text">
            <span className="brand-title">Sweety</span>
            <span className="brand-sub">Glucose Care</span>
          </span>
        </NavLink>

        <nav className="nav-links" aria-label="Main navigation">
          {user?.role === 'doctor' ? (
            <NavLink to="/doctor" className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}>
              <UsersIcon size={15} />
              <span>Patients</span>
            </NavLink>
          ) : (
            <>
              <NavLink to="/" end className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}>
                <GridIcon size={15} />
                <span>Dashboard</span>
              </NavLink>
              <NavLink to="/readings" className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}>
                <ListIcon size={15} />
                <span>Readings</span>
              </NavLink>
              <NavLink to="/reports" className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}>
                <ChartIcon size={15} />
                <span>Reports</span>
              </NavLink>
            </>
          )}
        </nav>

        <div className="nav-user">
          <div className="user-chip">
            <span className="user-avatar" aria-hidden="true">
              {getInitials(user?.name)}
            </span>
            <span className="user-name">{user?.name}</span>
            {user?.role === 'doctor' && <span className="badge badge-normal">Doctor</span>}
          </div>
          <button type="button" className="btn btn-secondary btn-sm" onClick={handleLogout}>
            Sign out
          </button>
        </div>
      </div>
    </header>
  );
}
