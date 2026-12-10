import { useEffect, useState, useCallback } from 'react';
import { CheckCircle2, Ban, Trash2, ShieldAlert, Users, FileCheck2 } from 'lucide-react';
import { apiRequest } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { RESOURCE_TYPE_META, formatDate } from '../utils/resourceMeta';

export default function AdminPage({ onResourceChanged }) {
  const { user: currentUser } = useAuth();
  const [activeTab, setActiveTab] = useState('moderation');
  const [stats, setStats] = useState(null);

  const [resourceFilter, setResourceFilter] = useState('flagged');
  const [resources, setResources] = useState([]);
  const [users, setUsers] = useState([]);
  const [userSearch, setUserSearch] = useState('');

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadStats = useCallback(async () => {
    const data = await apiRequest('/admin/stats');
    setStats(data.stats);
  }, []);

  const loadResources = useCallback(async () => {
    const params = new URLSearchParams({ filter: resourceFilter });
    const data = await apiRequest(`/admin/resources?${params.toString()}`);
    setResources(data.resources || []);
  }, [resourceFilter]);

  const loadUsers = useCallback(async () => {
    const params = new URLSearchParams({ q: userSearch });
    const data = await apiRequest(`/admin/users?${params.toString()}`);
    setUsers(data.users || []);
  }, [userSearch]);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      await Promise.all([loadStats(), loadResources(), loadUsers()]);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [loadStats, loadResources, loadUsers]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  async function handleModerate(resourceId, action) {
    setError('');
    try {
      await apiRequest(`/admin/resources/${resourceId}/moderate`, {
        method: 'PATCH',
        body: JSON.stringify({ action }),
      });
      await Promise.all([loadStats(), loadResources()]);
      onResourceChanged?.();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handlePermanentDeleteResource(resourceId) {
    if (!window.confirm('Permanently delete this resource and its file?')) return;
    setError('');
    try {
      await apiRequest(`/resources/${resourceId}`, { method: 'DELETE' });
      await Promise.all([loadStats(), loadResources()]);
      onResourceChanged?.();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleToggleSuspend(targetUser) {
    setError('');
    try {
      await apiRequest(`/admin/users/${targetUser._id}/suspend`, {
        method: 'PATCH',
        body: JSON.stringify({ isSuspended: !targetUser.isSuspended }),
      });
      await Promise.all([loadStats(), loadUsers()]);
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleDeleteUser(targetUser) {
    if (!window.confirm(`Delete user "${targetUser.name}" and all their uploaded materials?`)) return;
    setError('');
    try {
      await apiRequest(`/admin/users/${targetUser._id}`, { method: 'DELETE' });
      await Promise.all([loadStats(), loadUsers(), loadResources()]);
      onResourceChanged?.();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div className="container">
      <div style={{ marginBottom: 22 }}>
        <h1 style={{ margin: '0 0 4px', fontFamily: 'var(--font-serif)', fontSize: '1.9rem' }}>
          Administrator Moderation Panel
        </h1>
        <p style={{ margin: 0, color: 'var(--ink-muted)', fontSize: '0.92rem' }}>
          Monitor student accounts, review flagged study materials, and keep the repository accurate.
        </p>
      </div>

      {stats && (
        <div className="stats-grid">
          <div className="stat-card">
            <div className="stat-label">Registered Users</div>
            <div className="stat-value">{stats.totalUsers}</div>
            <div style={{ fontSize: '0.78rem', color: 'var(--ink-soft)' }}>
              {stats.suspendedUsers} suspended
            </div>
          </div>
          <div className="stat-card">
            <div className="stat-label">Approved Resources</div>
            <div className="stat-value">{stats.totalResources}</div>
            <div style={{ fontSize: '0.78rem', color: 'var(--ink-soft)' }}>
              {stats.removedResources} removed
            </div>
          </div>
          <div className="stat-card">
            <div className="stat-label">Flagged Queue</div>
            <div
              className="stat-value"
              style={{ color: stats.flaggedResources > 0 ? 'var(--amber)' : 'var(--primary)' }}
            >
              {stats.flaggedResources}
            </div>
          </div>
          <div className="stat-card">
            <div className="stat-label">Platform Downloads</div>
            <div className="stat-value">{stats.totalDownloads}</div>
            <div style={{ fontSize: '0.78rem', color: 'var(--ink-soft)' }}>
              {stats.totalUpvotes} total upvotes
            </div>
          </div>
        </div>
      )}

      <div style={{ display: 'flex', gap: 10, marginBottom: 16 }}>
        <button
          type="button"
          className={`btn ${activeTab === 'moderation' ? 'btn-primary' : 'btn-secondary'}`}
          onClick={() => setActiveTab('moderation')}
        >
          <ShieldAlert size={16} />
          Content Moderation
        </button>
        <button
          type="button"
          className={`btn ${activeTab === 'users' ? 'btn-primary' : 'btn-secondary'}`}
          onClick={() => setActiveTab('users')}
        >
          <Users size={16} />
          User Management
        </button>
      </div>

      {error && <div className="alert alert-error" style={{ marginBottom: 16 }}>{error}</div>}

      {activeTab === 'moderation' ? (
        <div className="panel">
          <div className="panel-header">
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {[
                { key: 'flagged', label: 'Flagged Queue' },
                { key: 'all', label: 'All Resources' },
                { key: 'approved', label: 'Approved' },
                { key: 'removed', label: 'Removed' },
              ].map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  className={`filter-pill ${resourceFilter === tab.key ? 'active' : ''}`}
                  onClick={() => setResourceFilter(tab.key)}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {loading ? (
            <div style={{ padding: 28, textAlign: 'center', color: 'var(--ink-muted)' }}>
              Loading moderation queue...
            </div>
          ) : resources.length === 0 ? (
            <div style={{ padding: 36, textAlign: 'center', color: 'var(--ink-muted)' }}>
              <FileCheck2 size={28} color="var(--primary)" />
              <div style={{ marginTop: 8 }}>No resources in this moderation view.</div>
            </div>
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Resource</th>
                    <th>Uploader</th>
                    <th>Flag / Status</th>
                    <th>Created</th>
                    <th style={{ textAlign: 'right' }}>Moderation Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {resources.map((item) => {
                    const meta = RESOURCE_TYPE_META[item.resourceType] || RESOURCE_TYPE_META.pdf_notes;
                    return (
                      <tr key={item._id}>
                        <td>
                          <div style={{ fontWeight: 600 }}>{item.title}</div>
                          <div style={{ fontSize: '0.78rem', color: 'var(--ink-muted)' }}>
                            {item.subject} · {meta.label}
                          </div>
                        </td>
                        <td>
                          <div>{item.uploadedBy?.name || 'Unknown'}</div>
                          <div style={{ fontSize: '0.76rem', color: 'var(--ink-soft)' }}>
                            {item.uploadedBy?.email}
                          </div>
                        </td>
                        <td>
                          {item.status === 'removed' ? (
                            <span className="badge badge-pdf">Removed</span>
                          ) : item.isFlagged ? (
                            <div>
                              <span className="badge badge-pyq">Flagged</span>
                              {item.flagReason && (
                                <div style={{ fontSize: '0.78rem', color: 'var(--danger)', marginTop: 4 }}>
                                  “{item.flagReason}”
                                </div>
                              )}
                            </div>
                          ) : (
                            <span
                              className="badge"
                              style={{ background: 'var(--primary-soft)', color: 'var(--primary)' }}
                            >
                              Approved
                            </span>
                          )}
                        </td>
                        <td style={{ color: 'var(--ink-muted)' }}>{formatDate(item.createdAt)}</td>
                        <td>
                          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 6, flexWrap: 'wrap' }}>
                            {(item.isFlagged || item.status === 'removed') && (
                              <button
                                type="button"
                                className="btn btn-secondary btn-sm"
                                onClick={() => handleModerate(item._id, 'approve')}
                              >
                                <CheckCircle2 size={14} color="var(--primary)" />
                                Approve
                              </button>
                            )}
                            {item.status !== 'removed' && (
                              <button
                                type="button"
                                className="btn btn-secondary btn-sm"
                                onClick={() => handleModerate(item._id, 'remove')}
                              >
                                <Ban size={14} color="var(--amber)" />
                                Remove
                              </button>
                            )}
                            <button
                              type="button"
                              className="btn btn-danger btn-sm"
                              onClick={() => handlePermanentDeleteResource(item._id)}
                            >
                              <Trash2 size={14} />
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
          )}
        </div>
      ) : (
        <div className="panel">
          <div className="panel-header">
            <strong>Registered Students &amp; Staff</strong>
            <input
              type="search"
              className="input"
              style={{ maxWidth: 280 }}
              placeholder="Filter users by name, email, dept..."
              value={userSearch}
              onChange={(e) => setUserSearch(e.target.value)}
            />
          </div>

          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Name &amp; Email</th>
                  <th>Department / Semester</th>
                  <th>Role</th>
                  <th>Uploads</th>
                  <th>Status</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {users.map((u) => {
                  const isSelf = u._id === currentUser?._id;
                  return (
                    <tr key={u._id}>
                      <td>
                        <div style={{ fontWeight: 600 }}>{u.name}</div>
                        <div style={{ fontSize: '0.78rem', color: 'var(--ink-soft)' }}>{u.email}</div>
                      </td>
                      <td>
                        <div>{u.department}</div>
                        <div style={{ fontSize: '0.76rem', color: 'var(--ink-soft)' }}>{u.semester}</div>
                      </td>
                      <td>
                        <span className={`role-tag ${u.role === 'admin' ? 'admin' : ''}`}>
                          {u.role}
                        </span>
                      </td>
                      <td>{u.uploadsCount || 0}</td>
                      <td>
                        {u.isSuspended ? (
                          <span className="badge badge-pdf">Suspended</span>
                        ) : (
                          <span
                            className="badge"
                            style={{ background: 'var(--primary-soft)', color: 'var(--primary)' }}
                          >
                            Active
                          </span>
                        )}
                      </td>
                      <td>
                        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 6 }}>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            disabled={isSelf}
                            onClick={() => handleToggleSuspend(u)}
                          >
                            {u.isSuspended ? 'Reactivate' : 'Suspend'}
                          </button>
                          <button
                            type="button"
                            className="btn btn-danger btn-sm"
                            disabled={isSelf}
                            onClick={() => handleDeleteUser(u)}
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
