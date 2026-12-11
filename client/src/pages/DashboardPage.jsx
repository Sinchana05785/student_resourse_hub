import { useEffect, useState, useCallback } from 'react';
import {
  Edit3,
  Trash2,
  PlusCircle,
  ExternalLink,
  Download,
  Bookmark,
  History,
  Eye,
  UserCheck,
  Award,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { apiRequest } from '../api/client';
import { useAuth } from '../context/AuthContext';
import UploadModal from '../components/UploadModal';
import ResourceCard from '../components/ResourceCard';
import ResourceDetailModal from '../components/ResourceDetailModal';
import {
  DEPARTMENTS,
  RESOURCE_TYPE_META,
  SEMESTERS,
  SUBJECT_SUGGESTIONS,
  formatDate,
  formatRelativeTime,
} from '../utils/resourceMeta';
import {
  toggleResourceBookmark,
  toggleResourceUpvote,
  triggerResourceDownload,
} from '../utils/resourceActions';

export default function DashboardPage({ refreshSignal, onOpenUpload, onResourceChanged }) {
  const { user, refreshUser } = useAuth();
  const navigate = useNavigate();

  const [activeTab, setActiveTab] = useState('uploads');
  const [resources, setResources] = useState([]);
  const [bookmarks, setBookmarks] = useState([]);
  const [downloadHistory, setDownloadHistory] = useState([]);
  const [recentViews, setRecentViews] = useState([]);
  const [badges, setBadges] = useState([]);
  const [stats, setStats] = useState({
    totalUploads: 0,
    activeUploads: 0,
    pendingUploads: 0,
    totalUpvotes: 0,
    totalDownloads: 0,
    bookmarksCount: 0,
    downloadsHistoryCount: 0,
    recentViewsCount: 0,
  });

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [profileSuccess, setProfileSuccess] = useState('');
  const [editingResource, setEditingResource] = useState(null);
  const [selectedResource, setSelectedResource] = useState(null);

  // Profile form state
  const [profileName, setProfileName] = useState(user?.name || '');
  const [profileDept, setProfileDept] = useState(user?.department || 'CSE');
  const [profileSem, setProfileSem] = useState(user?.semester || 'Semester 1');
  const [profileBio, setProfileBio] = useState(user?.bio || '');
  const [preferredSubjects, setPreferredSubjects] = useState(user?.preferredSubjects || []);
  const [savingProfile, setSavingProfile] = useState(false);

  useEffect(() => {
    if (!user) return;
    setProfileName(user.name || '');
    setProfileDept(DEPARTMENTS.includes(user.department) ? user.department : 'CSE');
    setProfileSem(SEMESTERS.includes(user.semester) ? user.semester : 'Semester 1');
    setProfileBio(user.bio || '');
    setPreferredSubjects(user.preferredSubjects || []);
  }, [user]);

  const loadDashboardData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [mineData, summaryData, bookmarkData, downloadsData, recentData] = await Promise.all([
        apiRequest('/resources/mine'),
        apiRequest('/auth/profile/summary'),
        apiRequest('/resources/bookmarks'),
        apiRequest('/resources/history/downloads'),
        apiRequest('/resources/history/recent'),
      ]);

      setResources(mineData.resources || []);
      setBookmarks(bookmarkData.resources || []);
      setDownloadHistory(downloadsData.resources || []);
      setRecentViews(recentData.resources || []);
      setBadges(summaryData.badges || []);
      setStats({
        ...(mineData.stats || {}),
        ...(summaryData.metrics || {}),
      });
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboardData();
  }, [loadDashboardData, refreshSignal]);

  async function handleDelete(resourceId) {
    if (!window.confirm('Delete this uploaded study resource permanently?')) return;
    try {
      await apiRequest(`/resources/${resourceId}`, { method: 'DELETE' });
      await loadDashboardData();
      onResourceChanged?.();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleProfileSubmit(e) {
    e.preventDefault();
    setError('');
    setProfileSuccess('');
    setSavingProfile(true);
    try {
      await apiRequest('/auth/profile', {
        method: 'PUT',
        body: JSON.stringify({
          name: profileName,
          department: profileDept,
          semester: profileSem,
          bio: profileBio,
          preferredSubjects,
        }),
      });
      await refreshUser();
      setProfileSuccess('Profile and AI recommendation preferences updated!');
      onResourceChanged?.();
    } catch (err) {
      setError(err.message);
    } finally {
      setSavingProfile(false);
    }
  }

  function toggleSubjectPreference(subj) {
    setPreferredSubjects((prev) =>
      prev.includes(subj) ? prev.filter((s) => s !== subj) : [...prev, subj]
    );
  }

  function patchCardLists(resourceId, updater) {
    setBookmarks((prev) => prev.map((r) => (r._id === resourceId ? updater(r) : r)));
    setDownloadHistory((prev) => prev.map((r) => (r._id === resourceId ? updater(r) : r)));
    setRecentViews((prev) => prev.map((r) => (r._id === resourceId ? updater(r) : r)));
    setSelectedResource((prev) => (prev && prev._id === resourceId ? updater(prev) : prev));
  }

  async function handleUpvote(id) {
    if (!user) return navigate('/auth');
    const data = await toggleResourceUpvote(id);
    patchCardLists(id, (item) => ({ ...item, hasUpvoted: data.upvoted, upvotesCount: data.upvotesCount }));
  }

  async function handleBookmark(id) {
    if (!user) return navigate('/auth');
    const data = await toggleResourceBookmark(id);
    patchCardLists(id, (item) => ({ ...item, hasBookmarked: data.bookmarked }));
    if (!data.bookmarked) {
      setBookmarks((prev) => prev.filter((b) => b._id !== id));
    }
  }

  async function handleDownload(resource) {
    const nextCount = await triggerResourceDownload(resource);
    patchCardLists(resource._id, (item) => ({ ...item, downloadsCount: nextCount }));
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

        <button type="button" className="btn btn-primary" onClick={() => onOpenUpload('pdf_notes')}>
          <PlusCircle size={16} />
          Upload New Resource
        </button>
      </div>

      <div className="stats-grid">
        <div className="stat-card">
          <div className="stat-label">My Uploads</div>
          <div className="stat-value">{stats.totalUploads}</div>
          <div style={{ fontSize: '0.78rem', color: 'var(--ink-soft)' }}>
            {stats.activeUploads} published · {stats.pendingUploads || 0} pending
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Upvotes Earned</div>
          <div className="stat-value">{stats.totalUpvotes}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Saved Bookmarks</div>
          <div className="stat-value">{bookmarks.length}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Download History</div>
          <div className="stat-value">{downloadHistory.length}</div>
        </div>
      </div>

      {badges.length > 0 && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 18 }}>
          <span style={{ fontSize: '0.84rem', fontWeight: 600, color: 'var(--ink-muted)' }}>
            <Award size={15} style={{ verticalAlign: 'middle', marginRight: 4 }} />
            Earned Badges:
          </span>
          {badges.map((b) => (
            <span key={b.id} className={`achievement-badge ${b.tier}`} title={b.description}>
              {b.name}
            </span>
          ))}
        </div>
      )}

      <div className="tab-strip">
        <button
          type="button"
          className={`btn ${activeTab === 'uploads' ? 'btn-primary' : 'btn-secondary'}`}
          onClick={() => setActiveTab('uploads')}
        >
          My Uploads ({resources.length})
        </button>
        <button
          type="button"
          className={`btn ${activeTab === 'bookmarks' ? 'btn-primary' : 'btn-secondary'}`}
          onClick={() => setActiveTab('bookmarks')}
        >
          <Bookmark size={15} />
          Bookmarks ({bookmarks.length})
        </button>
        <button
          type="button"
          className={`btn ${activeTab === 'downloads' ? 'btn-primary' : 'btn-secondary'}`}
          onClick={() => setActiveTab('downloads')}
        >
          <History size={15} />
          Download History ({downloadHistory.length})
        </button>
        <button
          type="button"
          className={`btn ${activeTab === 'recent' ? 'btn-primary' : 'btn-secondary'}`}
          onClick={() => setActiveTab('recent')}
        >
          <Eye size={15} />
          Recently Viewed ({recentViews.length})
        </button>
        <button
          type="button"
          className={`btn ${activeTab === 'profile' ? 'btn-primary' : 'btn-secondary'}`}
          onClick={() => setActiveTab('profile')}
        >
          <UserCheck size={15} />
          Profile &amp; Preferences
        </button>
      </div>

      {error && <div className="alert alert-error" style={{ marginBottom: 16 }}>{error}</div>}

      {activeTab === 'uploads' && (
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
              <button type="button" className="btn btn-primary btn-sm" onClick={() => onOpenUpload('pdf_notes')}>
                Share Your First Resource
              </button>
            </div>
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Title &amp; Details</th>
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
                            {item.subject} · {item.department} · {item.semester}
                          </div>
                        </td>
                        <td>
                          <span className={`badge ${meta.badgeClass}`}>{meta.label}</span>
                        </td>
                        <td>{item.upvotesCount || 0}</td>
                        <td>{item.downloadsCount || 0}</td>
                        <td>
                          {item.status === 'pending' ? (
                            <span className="badge badge-pyq">Pending Approval</span>
                          ) : item.status === 'rejected' ? (
                            <div>
                              <span className="badge badge-pdf">Rejected</span>
                              {item.rejectionReason && (
                                <div style={{ fontSize: '0.74rem', color: 'var(--danger)', marginTop: 3 }}>
                                  {item.rejectionReason}
                                </div>
                              )}
                            </div>
                          ) : item.status === 'removed' ? (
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
      )}

      {activeTab === 'bookmarks' && (
        bookmarks.length === 0 ? (
          <div className="empty-state">
            No bookmarked study materials yet. Click <strong>Save</strong> on any resource card to keep it here!
          </div>
        ) : (
          <div className="resource-grid">
            {bookmarks.map((resource) => (
              <ResourceCard
                key={resource._id}
                resource={resource}
                onToggleUpvote={handleUpvote}
                onToggleBookmark={handleBookmark}
                onDownload={handleDownload}
                onOpenDetail={setSelectedResource}
              />
            ))}
          </div>
        )
      )}

      {activeTab === 'downloads' && (
        <div className="panel">
          <div className="panel-header">
            <strong>Download &amp; External Visit History</strong>
            <span style={{ fontSize: '0.84rem', color: 'var(--ink-muted)' }}>
              {downloadHistory.length} items
            </span>
          </div>
          {downloadHistory.length === 0 ? (
            <div style={{ padding: 32, textAlign: 'center', color: 'var(--ink-muted)' }}>
              No downloads recorded yet.
            </div>
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Resource</th>
                    <th>Subject / Semester</th>
                    <th>Last Accessed</th>
                    <th>Times</th>
                    <th style={{ textAlign: 'right' }}>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {downloadHistory.map((item) => (
                    <tr key={item._id}>
                      <td>
                        <strong style={{ cursor: 'pointer' }} onClick={() => setSelectedResource(item)}>
                          {item.title}
                        </strong>
                      </td>
                      <td style={{ color: 'var(--ink-muted)' }}>
                        {item.subject} · {item.semester}
                      </td>
                      <td style={{ color: 'var(--ink-muted)' }}>{formatRelativeTime(item.lastAccessedAt)}</td>
                      <td>{item.accessCount}</td>
                      <td style={{ textAlign: 'right' }}>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => handleDownload(item)}
                        >
                          <Download size={14} />
                          Download Again
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {activeTab === 'recent' && (
        recentViews.length === 0 ? (
          <div className="empty-state">
            Resources you open or preview will appear here for quick access.
          </div>
        ) : (
          <div className="resource-grid">
            {recentViews.map((resource) => (
              <ResourceCard
                key={resource._id}
                resource={resource}
                onToggleUpvote={handleUpvote}
                onToggleBookmark={handleBookmark}
                onDownload={handleDownload}
                onOpenDetail={setSelectedResource}
              />
            ))}
          </div>
        )
      )}

      {activeTab === 'profile' && (
        <div className="panel" style={{ padding: 24 }}>
          <h2 style={{ margin: '0 0 6px', fontSize: '1.2rem' }}>Profile &amp; Recommendation Settings</h2>
          <p style={{ margin: '0 0 18px', fontSize: '0.88rem', color: 'var(--ink-muted)' }}>
            Keep your department, semester, and favorite subjects up to date for tailored AI recommendations.
          </p>

          {profileSuccess && <div className="alert alert-success" style={{ marginBottom: 14 }}>{profileSuccess}</div>}

          <form className="form-grid" onSubmit={handleProfileSubmit} style={{ maxWidth: 640 }}>
            <div className="field">
              <label htmlFor="prof-name">Full Name</label>
              <input
                id="prof-name"
                className="input"
                value={profileName}
                onChange={(e) => setProfileName(e.target.value)}
                required
              />
            </div>

            <div className="form-row-2">
              <div className="field">
                <label htmlFor="prof-dept">Department</label>
                <select
                  id="prof-dept"
                  className="select"
                  value={profileDept}
                  onChange={(e) => setProfileDept(e.target.value)}
                >
                  {DEPARTMENTS.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label htmlFor="prof-sem">Current Semester</label>
                <select
                  id="prof-sem"
                  className="select"
                  value={profileSem}
                  onChange={(e) => setProfileSem(e.target.value)}
                >
                  {SEMESTERS.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="field">
              <label htmlFor="prof-bio">Academic Bio</label>
              <textarea
                id="prof-bio"
                className="textarea"
                rows={3}
                placeholder="Share your study interests or courses you're taking..."
                value={profileBio}
                onChange={(e) => setProfileBio(e.target.value)}
                maxLength={400}
              />
            </div>

            <div className="field">
              <label>Preferred Subjects (used for AI Recommendations &amp; Notifications)</label>
              <div className="pill-strip">
                {SUBJECT_SUGGESTIONS.map((subj) => {
                  const selected = preferredSubjects.includes(subj);
                  return (
                    <button
                      key={subj}
                      type="button"
                      className={`filter-pill ${selected ? 'active' : ''}`}
                      onClick={() => toggleSubjectPreference(subj)}
                    >
                      {subj}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <button type="submit" className="btn btn-primary" disabled={savingProfile}>
                {savingProfile ? 'Saving...' : 'Save Profile'}
              </button>
            </div>
          </form>
        </div>
      )}

      <UploadModal
        isOpen={Boolean(editingResource)}
        initialResource={editingResource}
        onClose={() => setEditingResource(null)}
        onSaved={() => {
          loadDashboardData();
          onResourceChanged?.();
        }}
      />

      <ResourceDetailModal
        resource={selectedResource}
        user={user}
        onClose={() => setSelectedResource(null)}
        onToggleUpvote={handleUpvote}
        onToggleBookmark={handleBookmark}
        onDownload={handleDownload}
        onResourceUpdated={(updated) => patchCardLists(updated._id, () => updated)}
        onRequireAuth={() => {
          setSelectedResource(null);
          navigate('/auth');
        }}
      />
    </div>
  );
}
