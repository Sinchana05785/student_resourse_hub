import { useEffect, useState, useCallback } from 'react';
import { ClipboardList, PlusCircle, Search } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { apiRequest } from '../api/client';
import { useAuth } from '../context/AuthContext';
import ResourceCard from '../components/ResourceCard';
import ResourceDetailModal from '../components/ResourceDetailModal';
import { DEPARTMENTS, EXAM_TYPES, SEMESTERS } from '../utils/resourceMeta';
import {
  toggleResourceBookmark,
  toggleResourceUpvote,
  triggerResourceDownload,
} from '../utils/resourceActions';

export default function PyqPage({ refreshSignal, onOpenUpload }) {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [resources, setResources] = useState([]);
  const [searchInput, setSearchInput] = useState('');
  const [department, setDepartment] = useState('All');
  const [semester, setSemester] = useState('All');
  const [examType, setExamType] = useState('All');
  const [examYear, setExamYear] = useState('All');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedResource, setSelectedResource] = useState(null);

  const loadPyqs = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams({
        type: 'pyq',
        q: searchInput,
        department,
        semester,
        examType,
        examYear,
        sort: 'recent',
        limit: '30',
      });
      const data = await apiRequest(`/resources?${params.toString()}`);
      setResources(data.resources || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [searchInput, department, semester, examType, examYear]);

  useEffect(() => {
    loadPyqs();
  }, [loadPyqs, refreshSignal]);

  function patchResource(resourceId, updater) {
    setResources((prev) => prev.map((r) => (r._id === resourceId ? updater(r) : r)));
    setSelectedResource((prev) => (prev && prev._id === resourceId ? updater(prev) : prev));
  }

  async function handleUpvote(id) {
    if (!user) return navigate('/auth');
    const data = await toggleResourceUpvote(id);
    patchResource(id, (item) => ({ ...item, hasUpvoted: data.upvoted, upvotesCount: data.upvotesCount }));
  }

  async function handleBookmark(id) {
    if (!user) return navigate('/auth');
    const data = await toggleResourceBookmark(id);
    patchResource(id, (item) => ({ ...item, hasBookmarked: data.bookmarked }));
  }

  async function handleDownload(resource) {
    const nextCount = await triggerResourceDownload(resource);
    patchResource(resource._id, (item) => ({ ...item, downloadsCount: nextCount }));
  }

  return (
    <div className="container">
      <section className="hero">
        <div className="hero-top">
          <div>
            <h1 className="hero-title" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <ClipboardList size={28} color="var(--amber)" />
              Previous Year Question Papers (PYQ Archive)
            </h1>
            <p className="hero-subtitle">
              Browse mid-semester, end-semester, and model question papers organized by department,
              semester, and exam year. Preview papers inline before downloading.
            </p>
          </div>
          <button type="button" className="btn btn-primary" onClick={() => onOpenUpload('pyq')}>
            <PlusCircle size={16} />
            Upload PYQ
          </button>
        </div>

        <div className="hero-search-row" style={{ gridTemplateColumns: '1fr auto auto auto auto' }}>
          <div className="search-input-wrap">
            <Search size={17} />
            <input
              type="search"
              className="input"
              placeholder="Search PYQs by subject or topic (e.g., Operating Systems, DBMS)..."
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
            />
          </div>

          <select className="select select-compact" value={department} onChange={(e) => setDepartment(e.target.value)}>
            <option value="All">All Departments</option>
            {DEPARTMENTS.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>

          <select className="select select-compact" value={semester} onChange={(e) => setSemester(e.target.value)}>
            <option value="All">All Semesters</option>
            {SEMESTERS.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>

          <select className="select select-compact" value={examType} onChange={(e) => setExamType(e.target.value)}>
            <option value="All">All Exam Types</option>
            {EXAM_TYPES.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>

          <select className="select select-compact" value={examYear} onChange={(e) => setExamYear(e.target.value)}>
            <option value="All">All Years</option>
            {['2026', '2025', '2024', '2023', '2022'].map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
        </div>
      </section>

      {error && <div className="alert alert-error" style={{ marginBottom: 16 }}>{error}</div>}

      {loading ? (
        <div className="empty-state">Loading previous year question papers...</div>
      ) : resources.length === 0 ? (
        <div className="empty-state">
          <h3 style={{ marginTop: 0 }}>No question papers match these filters</h3>
          <p style={{ marginBottom: 16 }}>Help future batches by uploading a previous-year paper!</p>
          <button type="button" className="btn btn-primary" onClick={() => onOpenUpload('pyq')}>
            Upload Question Paper
          </button>
        </div>
      ) : (
        <div className="resource-grid">
          {resources.map((resource) => (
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
      )}

      <ResourceDetailModal
        resource={selectedResource}
        user={user}
        onClose={() => setSelectedResource(null)}
        onToggleUpvote={handleUpvote}
        onToggleBookmark={handleBookmark}
        onDownload={handleDownload}
        onResourceUpdated={(updated) => patchResource(updated._id, () => updated)}
        onRequireAuth={() => {
          setSelectedResource(null);
          navigate('/auth');
        }}
      />
    </div>
  );
}
