import { useEffect, useState, useCallback } from 'react';
import {
  CheckCircle2,
  Ban,
  Trash2,
  ShieldAlert,
  Users,
  FileCheck2,
  BarChart3,
  Clock,
  XCircle,
  Eye,
  ExternalLink,
  UserCheck,
} from 'lucide-react';
import { apiRequest, getToken } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { RESOURCE_TYPE_META, formatDate } from '../utils/resourceMeta';

export default function AdminPage({ onResourceChanged }) {
  const { user: currentUser } = useAuth();
  const [activeTab, setActiveTab] = useState('pending');
  const [stats, setStats] = useState(null);

  const [resourceFilter, setResourceFilter] = useState('pending');
  const [resources, setResources] = useState([]);
  const [users, setUsers] = useState([]);
  const [userSearch, setUserSearch] = useState('');
  const [requireApproval, setRequireApproval] = useState(true);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadStats = useCallback(async () => {
    const data = await apiRequest('/admin/stats');
    setStats(data.stats);
    if (typeof data.stats?.requireAdminApproval === 'boolean') {
      setRequireApproval(data.stats.requireAdminApproval);
    }
  }, []);

  const loadResources = useCallback(async (overrideFilter) => {
    const filterToUse = overrideFilter || resourceFilter;
    const params = new URLSearchParams({ filter: filterToUse });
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

  async function handleTogglePreApproval() {
    setError('');
    try {
      const nextValue = !requireApproval;
      const data = await apiRequest('/admin/settings', {
        method: 'PATCH',
        body: JSON.stringify({ requireAdminApproval: nextValue }),
      });
      setRequireApproval(data.requireAdminApproval);
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleModerate(resourceId, action) {
    setError('');
    let rejectionReason = '';
    if (action === 'reject') {
      const input = window.prompt('Optional reason for rejecting this upload (shown to student):', '');
      if (input === null) return;
      rejectionReason = input;
    }

    try {
      await apiRequest(`/admin/resources/${resourceId}/moderate`, {
        method: 'PATCH',
        body: JSON.stringify({ action, rejectionReason }),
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

  async function handleApproveFaculty(targetUserId, action) {
    setError('');
    try {
      await apiRequest(`/admin/users/${targetUserId}/approve-faculty`, {
        method: 'PATCH',
        body: JSON.stringify({ action }),
      });
      await Promise.all([loadStats(), loadUsers()]);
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

  const maxSubjCount = Math.max(1, ...(stats?.bySubject?.map((s) => s.count) || [1]));
  const maxDeptCount = Math.max(1, ...(stats?.byDepartment?.map((d) => d.count) || [1]));

  return (
    <div className="container">
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 16,
          marginBottom: 22,
          flexWrap: 'wrap',
        }}
      >
        <div>
          <h1 style={{ margin: '0 0 4px', fontFamily: 'var(--font-serif)', fontSize: '1.9rem' }}>
            Administrator Control &amp; Analytics Panel
          </h1>
          <p style={{ margin: 0, color: 'var(--ink-muted)', fontSize: '0.92rem' }}>
            Approve student uploads, moderate flagged content, manage users, and inspect platform analytics.
          </p>
        </div>

        <label
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 8,
            padding: '8px 14px',
            background: 'var(--surface)',
            border: '1px solid var(--border)',
            borderRadius: 'var(--radius-sm)',
            fontSize: '0.84rem',
            fontWeight: 600,
            cursor: 'pointer',
          }}
        >
          <input
            type="checkbox"
            checked={requireApproval}
            onChange={handleTogglePreApproval}
          />
          <span>Require Admin Approval for student uploads</span>
        </label>
      </div>

      {stats && (
        <div className="stats-grid">
          <div className="stat-card">
            <div className="stat-label">Student Upload Requests</div>
            <div className="stat-value" style={{ color: stats.pendingResources > 0 ? 'var(--amber)' : 'var(--primary)' }}>
              {stats.pendingResources}
            </div>
            <div style={{ fontSize: '0.78rem', color: 'var(--ink-soft)' }}>
              awaiting approval · {stats.rejectedResources} rejected
            </div>
          </div>
          <div className="stat-card">
            <div className="stat-label">Approved Resources</div>
            <div className="stat-value">{stats.totalResources}</div>
            <div style={{ fontSize: '0.78rem', color: 'var(--ink-soft)' }}>
              {stats.flaggedResources} flagged · {stats.removedResources} removed
            </div>
          </div>
          <div className="stat-card">
            <div className="stat-label">Faculty Requests</div>
            <div className="stat-value" style={{ color: stats.pendingFaculty > 0 ? 'var(--amber)' : 'var(--primary)' }}>
              {stats.pendingFaculty || 0}
            </div>
            <div style={{ fontSize: '0.78rem', color: 'var(--ink-soft)' }}>
              pending admin approval
            </div>
          </div>
          <div className="stat-card">
            <div className="stat-label">Registered Users</div>
            <div className="stat-value">{stats.totalUsers}</div>
            <div style={{ fontSize: '0.78rem', color: 'var(--ink-soft)' }}>
              {stats.suspendedUsers} suspended
            </div>
          </div>
          <div className="stat-card">
            <div className="stat-label">Platform Engagement</div>
            <div className="stat-value">{stats.totalDownloads}</div>
            <div style={{ fontSize: '0.78rem', color: 'var(--ink-soft)' }}>
              downloads · {stats.totalUpvotes} upvotes
            </div>
          </div>
        </div>
      )}

      <div className="tab-strip">
        <button
          type="button"
          className={`btn ${activeTab === 'pending' ? 'btn-primary' : 'btn-secondary'}`}
          onClick={() => {
            setActiveTab('pending');
            setResourceFilter('pending');
          }}
        >
          <Clock size={16} />
          Approve Student Requests ({stats?.pendingResources || 0})
        </button>
        <button
          type="button"
          className={`btn ${activeTab === 'faculty' ? 'btn-primary' : 'btn-secondary'}`}
          onClick={() => setActiveTab('faculty')}
        >
          <UserCheck size={16} />
          Faculty Requests ({stats?.pendingFaculty || 0})
        </button>
        <button
          type="button"
          className={`btn ${activeTab === 'moderation' ? 'btn-primary' : 'btn-secondary'}`}
          onClick={() => {
            setActiveTab('moderation');
            setResourceFilter('flagged');
          }}
        >
          <ShieldAlert size={16} />
          Content Moderation ({stats?.flaggedResources || 0})
        </button>
        <button
          type="button"
          className={`btn ${activeTab === 'users' ? 'btn-primary' : 'btn-secondary'}`}
          onClick={() => setActiveTab('users')}
        >
          <Users size={16} />
          User Management
        </button>
        <button
          type="button"
          className={`btn ${activeTab === 'analytics' ? 'btn-primary' : 'btn-secondary'}`}
          onClick={() => setActiveTab('analytics')}
        >
          <BarChart3 size={16} />
          Resource Analytics
        </button>
      </div>

      {error && <div className="alert alert-error" style={{ marginBottom: 16 }}>{error}</div>}

      {(activeTab === 'pending' || activeTab === 'moderation') && (
        <div className="panel">
          <div className="panel-header">
            <div>
              <strong style={{ display: 'block', marginBottom: 6 }}>
                {resourceFilter === 'pending'
                  ? 'Approve Student Upload Requests'
                  : 'Resource Moderation Queue'}
              </strong>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {[
                  { key: 'pending', label: 'Student Requests (Pending)' },
                  { key: 'flagged', label: 'Flagged Reports' },
                  { key: 'all', label: 'All Resources' },
                  { key: 'approved', label: 'Approved' },
                  { key: 'rejected', label: 'Rejected' },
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
                    <th>Status / Reason</th>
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
                            {item.subject} · {item.department} · {item.semester} · {meta.label}
                          </div>
                        </td>
                        <td>
                          <div>{item.uploadedBy?.name || 'Unknown'}</div>
                          <div style={{ fontSize: '0.76rem', color: 'var(--ink-soft)' }}>
                            {item.uploadedBy?.email}
                          </div>
                        </td>
                        <td>
                          {item.status === 'pending' ? (
                            <span className="badge badge-pyq">Pending Approval</span>
                          ) : item.status === 'rejected' ? (
                            <div>
                              <span className="badge badge-pdf">Rejected</span>
                              {item.rejectionReason && (
                                <div style={{ fontSize: '0.76rem', color: 'var(--danger)', marginTop: 3 }}>
                                  {item.rejectionReason}
                                </div>
                              )}
                            </div>
                          ) : item.status === 'removed' ? (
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
                            {item.resourceType === 'link' && item.externalUrl ? (
                              <a
                                className="btn btn-ghost btn-sm"
                                href={item.externalUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                title="Open link"
                              >
                                <ExternalLink size={14} />
                                Open
                              </a>
                            ) : item.filePath ? (
                              <a
                                className="btn btn-ghost btn-sm"
                                href={`/api/resources/${item._id}/preview?token=${encodeURIComponent(getToken() || '')}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                title="Preview uploaded file"
                              >
                                <Eye size={14} />
                                Preview
                              </a>
                            ) : null}
                            {(item.status === 'pending' ||
                              item.status === 'rejected' ||
                              item.status === 'removed' ||
                              item.isFlagged) && (
                              <button
                                type="button"
                                className="btn btn-secondary btn-sm"
                                onClick={() => handleModerate(item._id, 'approve')}
                              >
                                <CheckCircle2 size={14} color="var(--primary)" />
                                Approve
                              </button>
                            )}
                            {item.status === 'pending' && (
                              <button
                                type="button"
                                className="btn btn-secondary btn-sm"
                                onClick={() => handleModerate(item._id, 'reject')}
                              >
                                <XCircle size={14} color="var(--danger)" />
                                Reject
                              </button>
                            )}
                            {item.status === 'approved' && (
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
      )}

      {activeTab === 'faculty' && (
        <div className="panel">
          <div className="panel-header">
            <div>
              <strong>Faculty Registration Requests</strong>
              <div style={{ fontSize: '0.8rem', color: 'var(--ink-muted)' }}>
                Only the Administrator can approve or decline faculty account requests.
              </div>
            </div>
          </div>

          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Faculty Member</th>
                  <th>Department</th>
                  <th>Status</th>
                  <th>Requested</th>
                  <th style={{ textAlign: 'right' }}>Approval Actions</th>
                </tr>
              </thead>
              <tbody>
                {users.filter((u) => u.role === 'faculty').length === 0 ? (
                  <tr>
                    <td colSpan={5} style={{ textAlign: 'center', padding: 28, color: 'var(--ink-muted)' }}>
                      No faculty registration requests found.
                    </td>
                  </tr>
                ) : (
                  users
                    .filter((u) => u.role === 'faculty')
                    .map((u) => (
                      <tr key={u._id}>
                        <td>
                          <div style={{ fontWeight: 600 }}>{u.name}</div>
                          <div style={{ fontSize: '0.78rem', color: 'var(--ink-soft)' }}>{u.email}</div>
                        </td>
                        <td>{u.department}</td>
                        <td>
                          {u.accountStatus === 'pending' ? (
                            <span className="badge badge-pyq">Pending Approval</span>
                          ) : u.accountStatus === 'rejected' ? (
                            <span className="badge badge-pdf">Rejected</span>
                          ) : (
                            <span
                              className="badge"
                              style={{ background: 'var(--primary-soft)', color: 'var(--primary)' }}
                            >
                              Approved
                            </span>
                          )}
                        </td>
                        <td style={{ color: 'var(--ink-muted)' }}>{formatDate(u.createdAt)}</td>
                        <td>
                          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 6 }}>
                            {u.accountStatus !== 'approved' && (
                              <button
                                type="button"
                                className="btn btn-secondary btn-sm"
                                onClick={() => handleApproveFaculty(u._id, 'approve')}
                              >
                                <CheckCircle2 size={14} color="var(--primary)" />
                                Approve
                              </button>
                            )}
                            {u.accountStatus !== 'rejected' && (
                              <button
                                type="button"
                                className="btn btn-danger btn-sm"
                                onClick={() => handleApproveFaculty(u._id, 'reject')}
                              >
                                <XCircle size={14} />
                                Reject
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === 'users' && (
        <div className="panel">
          <div className="panel-header">
            <strong>Registered Students, Faculty &amp; Admin</strong>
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
                  const isSelfOrAdmin = u._id === currentUser?._id || u.role === 'admin';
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
                        ) : u.accountStatus === 'pending' ? (
                          <span className="badge badge-pyq">Pending</span>
                        ) : u.accountStatus === 'rejected' ? (
                          <span className="badge badge-pdf">Rejected</span>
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
                          {u.role === 'faculty' && u.accountStatus === 'pending' && (
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() => handleApproveFaculty(u._id, 'approve')}
                            >
                              Approve
                            </button>
                          )}
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            disabled={isSelfOrAdmin}
                            onClick={() => handleToggleSuspend(u)}
                          >
                            {u.isSuspended ? 'Reactivate' : 'Suspend'}
                          </button>
                          <button
                            type="button"
                            className="btn btn-danger btn-sm"
                            disabled={isSelfOrAdmin}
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

      {activeTab === 'analytics' && stats && (
        <div style={{ display: 'grid', gap: 18 }}>
          <div className="form-row-2">
            <div className="panel" style={{ padding: 20 }}>
              <h3 style={{ margin: '0 0 14px', fontSize: '1.05rem' }}>Popular Subjects</h3>
              <div style={{ display: 'grid', gap: 10 }}>
                {(stats.bySubject || []).map((row) => (
                  <div key={row._id} className="analytics-bar-row">
                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={row._id}>
                      {row._id}
                    </span>
                    <div className="analytics-track">
                      <div
                        className="analytics-fill"
                        style={{ width: `${Math.round((row.count / maxSubjCount) * 100)}%` }}
                      />
                    </div>
                    <strong style={{ textAlign: 'right' }}>{row.count}</strong>
                  </div>
                ))}
              </div>
            </div>

            <div className="panel" style={{ padding: 20 }}>
              <h3 style={{ margin: '0 0 14px', fontSize: '1.05rem' }}>Resources by Department</h3>
              <div style={{ display: 'grid', gap: 10 }}>
                {(stats.byDepartment || []).map((row) => (
                  <div key={row._id || 'Other'} className="analytics-bar-row">
                    <span>{row._id || 'General'}</span>
                    <div className="analytics-track">
                      <div
                        className="analytics-fill"
                        style={{
                          width: `${Math.round((row.count / maxDeptCount) * 100)}%`,
                          background: 'var(--amber)',
                        }}
                      />
                    </div>
                    <strong style={{ textAlign: 'right' }}>{row.count}</strong>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="panel">
            <div className="panel-header">
              <strong>Top Active Contributors</strong>
            </div>
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Contributor</th>
                    <th>Department</th>
                    <th>Approved Uploads</th>
                    <th>Upvotes</th>
                    <th>Downloads</th>
                  </tr>
                </thead>
                <tbody>
                  {(stats.topContributors || []).map((c) => (
                    <tr key={c._id}>
                      <td><strong>{c.name}</strong></td>
                      <td>{c.department}</td>
                      <td>{c.uploads}</td>
                      <td>{c.upvotes}</td>
                      <td>{c.downloads}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
