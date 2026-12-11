import { useEffect, useState, useCallback } from 'react';
import { GraduationCap, BookCheck } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { apiRequest } from '../api/client';
import { useAuth } from '../context/AuthContext';
import ResourceCard from '../components/ResourceCard';
import ResourceDetailModal from '../components/ResourceDetailModal';
import { DEPARTMENTS, SEMESTERS, SUBJECT_SUGGESTIONS, UNITS } from '../utils/resourceMeta';
import {
  toggleResourceBookmark,
  toggleResourceUpvote,
  triggerResourceDownload,
} from '../utils/resourceActions';

export default function ExamPrepPage({ refreshSignal }) {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [resources, setResources] = useState([]);
  const [subject, setSubject] = useState('All');
  const [department, setDepartment] = useState('All');
  const [semester, setSemester] = useState('All');
  const [selectedUnit, setSelectedUnit] = useState('All');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedResource, setSelectedResource] = useState(null);

  const loadExamMaterials = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams({
        examPrep: 'true',
        subject,
        department,
        semester,
        unit: selectedUnit,
        sort: 'popular',
        limit: '36',
      });
      const data = await apiRequest(`/resources?${params.toString()}`);
      setResources(data.resources || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [subject, department, semester, selectedUnit]);

  useEffect(() => {
    loadExamMaterials();
  }, [loadExamMaterials, refreshSignal]);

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

  // Group materials cleanly by unit/category for structured exam revision
  const groupedByUnit = resources.reduce((acc, item) => {
    const key = item.unit || (item.resourceType === 'pyq' ? 'Question Papers' : 'General Revision');
    if (!acc[key]) acc[key] = [];
    acc[key].push(item);
    return acc;
  }, {});

  return (
    <div className="container">
      <section className="hero">
        <div className="hero-top">
          <div>
            <h1 className="hero-title" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <GraduationCap size={28} color="var(--primary)" />
              Exam Preparation Mode
            </h1>
            <p className="hero-subtitle">
              Focused study workspace organizing unit-wise notes, important questions, quick
              revision cheat sheets, and solved question papers by subject and semester.
            </p>
          </div>
        </div>

        <div className="pill-strip" style={{ marginTop: 18 }}>
          <button
            type="button"
            className={`filter-pill ${selectedUnit === 'All' ? 'active' : ''}`}
            onClick={() => setSelectedUnit('All')}
          >
            All Units &amp; Revision
          </button>
          {UNITS.map((u) => (
            <button
              key={u}
              type="button"
              className={`filter-pill ${selectedUnit === u ? 'active' : ''}`}
              onClick={() => setSelectedUnit(u)}
            >
              {u}
            </button>
          ))}
        </div>

        <div className="select-row" style={{ marginTop: 14 }}>
          <select className="select select-compact" value={subject} onChange={(e) => setSubject(e.target.value)}>
            <option value="All">All Subjects</option>
            {SUBJECT_SUGGESTIONS.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>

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
        </div>
      </section>

      {error && <div className="alert alert-error" style={{ marginBottom: 16 }}>{error}</div>}

      {loading ? (
        <div className="empty-state">Organizing unit-wise exam preparation materials...</div>
      ) : resources.length === 0 ? (
        <div className="empty-state">
          No exam preparation materials match these filters yet.
        </div>
      ) : (
        <div style={{ display: 'grid', gap: 28 }}>
          {Object.entries(groupedByUnit).map(([unitLabel, items]) => (
            <section key={unitLabel}>
              <div className="section-header-row">
                <h2 className="section-heading">
                  <BookCheck size={18} color="var(--primary)" />
                  {unitLabel}
                  <span className="chip-muted">{items.length}</span>
                </h2>
              </div>
              <div className="resource-grid">
                {items.map((resource) => (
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
            </section>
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
