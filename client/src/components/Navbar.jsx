import { useEffect, useState, useRef, useCallback } from 'react';
import {
  BookOpen,
  LayoutDashboard,
  LogOut,
  PlusCircle,
  ShieldCheck,
  LogIn,
  Bell,
  Trophy,
  ClipboardList,
  GraduationCap,
  CheckCheck,
} from 'lucide-react';
import { NavLink, Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../api/client';
import { formatRelativeTime } from '../utils/resourceMeta';

export default function Navbar({ onOpenUpload, refreshSignal }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const popoverRef = useRef(null);

  const loadNotifications = useCallback(async () => {
    if (!user) {
      setNotifications([]);
      setUnreadCount(0);
      return;
    }
    try {
      const data = await apiRequest('/notifications');
      setNotifications(data.notifications || []);
      setUnreadCount(data.unreadCount || 0);
    } catch {
      // Ignore silent polling errors
    }
  }, [user]);

  useEffect(() => {
    loadNotifications();
    if (!user) return undefined;
    const interval = setInterval(loadNotifications, 30000);
    return () => clearInterval(interval);
  }, [user, loadNotifications, refreshSignal]);

  useEffect(() => {
    function handleOutsideClick(e) {
      if (popoverRef.current && !popoverRef.current.contains(e.target)) {
        setNotifOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  async function handleMarkRead(notif) {
    if (!notif.isRead) {
      try {
        const data = await apiRequest(`/notifications/${notif._id}/read`, { method: 'PATCH' });
        setNotifications((prev) =>
          prev.map((n) => (n._id === notif._id ? { ...n, isRead: true } : n))
        );
        setUnreadCount(data.unreadCount ?? Math.max(0, unreadCount - 1));
      } catch {
        // Ignore
      }
    }
    setNotifOpen(false);
    if (notif.type === 'approval' || notif.type === 'rejection') {
      navigate('/dashboard');
    } else {
      navigate('/');
    }
  }

  async function handleMarkAllRead() {
    try {
      await apiRequest('/notifications/read-all', { method: 'PATCH' });
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
      setUnreadCount(0);
    } catch {
      // Ignore
    }
  }

  return (
    <header className="navbar">
      <div className="container navbar-inner">
        <Link to="/" className="brand">
          <span className="brand-mark">
            <BookOpen size={20} />
          </span>
          <span>
            Study Resource Hub
            <span className="brand-sub">Collaborative Campus Notes &amp; PYQs</span>
          </span>
        </Link>

        <nav className="nav-links" style={{ flexWrap: 'wrap' }}>
          <NavLink to="/" end className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
            Explore
          </NavLink>
          <NavLink to="/pyqs" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
            <ClipboardList size={15} />
            PYQs
          </NavLink>
          <NavLink
            to="/exam-prep"
            className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
          >
            <GraduationCap size={16} />
            Exam Prep
          </NavLink>
          <NavLink
            to="/leaderboard"
            className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
          >
            <Trophy size={15} />
            Leaderboard
          </NavLink>
          {user && (
            <NavLink
              to="/dashboard"
              className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
            >
              <LayoutDashboard size={15} />
              Dashboard
            </NavLink>
          )}
          {user?.role === 'admin' && (
            <NavLink to="/admin" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
              <ShieldCheck size={15} />
              Admin
            </NavLink>
          )}
        </nav>

        <div className="nav-actions">
          <button type="button" className="btn btn-primary" onClick={onOpenUpload}>
            <PlusCircle size={16} />
            Share
          </button>

          {user ? (
            <>
              <div className="notif-wrap" ref={popoverRef}>
                <button
                  type="button"
                  className="notif-bell-btn"
                  aria-label="Notifications"
                  onClick={() => {
                    setNotifOpen((prev) => !prev);
                    loadNotifications();
                  }}
                >
                  <Bell size={17} />
                  {unreadCount > 0 && (
                    <span className="notif-count">{unreadCount > 9 ? '9+' : unreadCount}</span>
                  )}
                </button>

                {notifOpen && (
                  <div className="notif-popover">
                    <div
                      style={{
                        padding: '10px 14px',
                        borderBottom: '1px solid var(--border)',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                      }}
                    >
                      <strong style={{ fontSize: '0.88rem' }}>Notifications</strong>
                      {unreadCount > 0 && (
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={handleMarkAllRead}
                        >
                          <CheckCheck size={14} />
                          Mark all read
                        </button>
                      )}
                    </div>
                    {notifications.length === 0 ? (
                      <div style={{ padding: 20, textAlign: 'center', fontSize: '0.84rem', color: 'var(--ink-muted)' }}>
                        No notifications yet.
                      </div>
                    ) : (
                      notifications.map((notif) => (
                        <div
                          key={notif._id}
                          className={`notif-item ${notif.isRead ? '' : 'unread'}`}
                          onClick={() => handleMarkRead(notif)}
                        >
                          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                            <strong style={{ fontSize: '0.82rem' }}>{notif.title}</strong>
                            <span style={{ fontSize: '0.72rem', color: 'var(--ink-soft)' }}>
                              {formatRelativeTime(notif.createdAt)}
                            </span>
                          </div>
                          <div style={{ fontSize: '0.78rem', color: 'var(--ink-muted)', marginTop: 3 }}>
                            {notif.message}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                )}
              </div>

              <Link to="/dashboard" className="user-pill" title={`${user.email} (${user.department})`}>
                <span>{user.name}</span>
                <span className={`role-tag ${user.role === 'admin' ? 'admin' : ''}`}>
                  {user.role}
                </span>
              </Link>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={logout}
                title="Sign out"
              >
                <LogOut size={16} />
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
