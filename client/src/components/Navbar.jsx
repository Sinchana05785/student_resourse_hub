import { BookOpen, LayoutDashboard, LogOut, PlusCircle, ShieldCheck, LogIn } from 'lucide-react';
import { NavLink, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function Navbar({ onOpenUpload }) {
  const { user, logout } = useAuth();

  return (
    <header className="navbar">
      <div className="container navbar-inner">
        <Link to="/" className="brand">
          <span className="brand-mark">
            <BookOpen size={20} />
          </span>
          <span>
            Study Resource Hub
            <span className="brand-sub">Collaborative Campus Notes & PYQs</span>
          </span>
        </Link>

        <nav className="nav-links">
          <NavLink to="/" end className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
            Explore
          </NavLink>
          {user && (
            <NavLink
              to="/dashboard"
              className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
            >
              <LayoutDashboard size={16} />
              My Dashboard
            </NavLink>
          )}
          {user?.role === 'admin' && (
            <NavLink to="/admin" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
              <ShieldCheck size={16} />
              Admin Panel
            </NavLink>
          )}
        </nav>

        <div className="nav-actions">
          <button type="button" className="btn btn-primary" onClick={onOpenUpload}>
            <PlusCircle size={16} />
            Share Resource
          </button>

          {user ? (
            <>
              <div className="user-pill" title={`${user.email} (${user.department})`}>
                <span>{user.name}</span>
                <span className={`role-tag ${user.role === 'admin' ? 'admin' : ''}`}>
                  {user.role}
                </span>
              </div>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={logout}
                title="Sign out"
              >
                <LogOut size={16} />
                Logout
              </button>
            </>
          ) : (
            <Link to="/auth" className="btn btn-secondary">
              <LogIn size={16} />
              Sign In
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}
