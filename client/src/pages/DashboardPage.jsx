import { useEffect, useState, useCallback } from 'react';
import { Edit3, Trash2, PlusCircle, ExternalLink, Download } from 'lucide-react';
import { apiRequest } from '../api/client';
import { useAuth } from '../context/AuthContext';
import UploadModal from '../components/UploadModal';
import { RESOURCE_TYPE_META, formatDate } from '../utils/resourceMeta';

export default function DashboardPage({ refreshSignal, onOpenUpload, onResourceChanged }) {
  const { user } = useAuth();
  const [resources, setResources] = useState([]);
  const [stats, setStats] = useState({
    totalUploads: 0,
    activeUploads: 0,
    totalUpvotes: 0,
    totalDownloads: 0,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [editingResource, setEditingResource] = useState(null);

  const loadMyUploads = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await apiRequest('/resources/mine');
      setResources(data.resources || []);
      setStats(
        data.stats || { totalUploads: 0, activeUploads: 0, totalUpvotes: 0, totalDownloads: 0 }
      );
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadMyUploads();
  }, [loadMyUploads, refreshSignal]);

  async function handleDelete(resourceId) {
    if (!window.confirm('Delete this uploaded study resource permanently?')) return;
    try {
      await apiRequest(`/resources/${resourceId}`, { method: 'DELETE' });
      await loadMyUploads();
      onResourceChanged?.();
    } catch (err) {
      setError(err.message);
    }
  }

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
            My Student Dashboard
          </h1>
          <p style={{ margin: 0, color: 'var(--ink-muted)', fontSize: '0.92rem' }}>
            Signed in as <strong>{user?.name}</strong> · {user?.department} ({user?.semester})
          </p>
        </div>

        <button type="button" className="btn btn-primary" onClick={onOpenUpload}>
          <PlusCircle size={16} />
          Upload New Resource
        </button>
      </div>

      <div className="stats-grid">
        <div className="stat-card">
          <div className="stat-label">Total Uploads</div>
          <div className="stat-value">{stats.totalUploads}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Active Listings</div>
          <div className="stat-value">{stats.activeUploads}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Total Upvotes Earned</div>
          <div className="stat-value">{stats.totalUpvotes}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Total Downloads / Visits</div>
          <div className="stat-value">{stats.totalDownloads}</div>
        </div>
      </div>

      {error && <div className="alert alert-error" style={{ marginBottom: 16 }}>{error}</div>}

      <div className="panel">
        <div className="panel-header">
          <strong>Manage Personal Uploads</strong>
          <span style={{ fontSize: '0.84rem', color: 'var(--ink-muted)' }}>
            {resources.length} item{resources.length === 1 ? '' : 's'}
          </span>
        </div>

        {loading ? (
          <div style={{ padding: 28, textAlign: 'center', color: 'var(--ink-muted)' }}>
            Loading your uploads...
          </div>
        ) : resources.length === 0 ? (
          <div style={{ padding: 36, textAlign: 'center', color: 'var(--ink-muted)' }}>
            <p style={{ marginTop: 0 }}>You haven’t uploaded any study resources yet.</p>
            <button type="button" className="btn btn-primary btn-sm" onClick={onOpenUpload}>
              Share Your First Resource
            </button>
          </div>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Title &amp; Subject</th>
                  <th>Type</th>
                  <th>Upvotes</th>
                  <th>Downloads</th>
                  <th>Status</th>
                  <th>Uploaded</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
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
                          {item.subject}
                        </div>
                      </td>
                      <td>
                        <span className={`badge ${meta.badgeClass}`}>{meta.label}</span>
                      </td>
                      <td>{item.upvotesCount || 0}</td>
                      <td>{item.downloadsCount || 0}</td>
                      <td>
                        {item.status === 'removed' ? (
                          <span className="badge badge-pdf">Removed by Admin</span>
                        ) : item.isFlagged ? (
                          <span className="badge badge-pyq">Under Review</span>
                        ) : (
                          <span
                            className="badge"
                            style={{ background: 'var(--primary-soft)', color: 'var(--primary)' }}
                          >
                            Published
                          </span>
                        )}
                      </td>
                      <td style={{ color: 'var(--ink-muted)' }}>{formatDate(item.createdAt)}</td>
                      <td>
                        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 6 }}>
                          {item.resourceType === 'link' ? (
                            <a
                              className="btn btn-ghost btn-sm"
                              href={item.externalUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              title="Open link"
                            >
                              <ExternalLink size={14} />
                            </a>
                          ) : (
                            <a
                              className="btn btn-ghost btn-sm"
                              href={`/api/resources/${item._id}/download`}
                              title="Download file"
                            >
                              <Download size={14} />
                            </a>
                          )}
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => setEditingResource(item)}
                          >
                            <Edit3 size={14} />
                            Edit
                          </button>
                          <button
                            type="button"
                            className="btn btn-danger btn-sm"
                            onClick={() => handleDelete(item._id)}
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

      <UploadModal
        isOpen={Boolean(editingResource)}
        initialResource={editingResource}
        onClose={() => setEditingResource(null)}
        onSaved={() => {
          loadMyUploads();
          onResourceChanged?.();
        }}
      />
    </div>
  );
}
