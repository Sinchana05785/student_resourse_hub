import { useEffect, useState, useCallback } from 'react';
import { Search, SlidersHorizontal, Sparkles, Flame, X, Star, ArrowBigUp } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { apiRequest } from '../api/client';
import { useAuth } from '../context/AuthContext';
import ResourceCard from '../components/ResourceCard';
import ResourceDetailModal from '../components/ResourceDetailModal';
import { DEPARTMENTS, RESOURCE_TYPE_META, SEMESTERS } from '../utils/resourceMeta';
import {
  toggleResourceBookmark,
  toggleResourceUpvote,
  triggerResourceDownload,
} from '../utils/resourceActions';

export default function ExplorePage({ refreshSignal, onOpenUpload }) {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [resources, setResources] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [trending, setTrending] = useState([]);
  const [recommendations, setRecommendations] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  const [searchInput, setSearchInput] = useState('');
  const [query, setQuery] = useState('');
  const [selectedSubject, setSelectedSubject] = useState('All');
  const [selectedDepartment, setSelectedDepartment] = useState('All');
  const [selectedSemester, setSelectedSemester] = useState('All');
  const [selectedType, setSelectedType] = useState('all');
  const [sortBy, setSortBy] = useState('trending');

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedResource, setSelectedResource] = useState(null);

  const fetchSpotlights = useCallback(async () => {
    try {
      const [subjData, trendData, recData] = await Promise.all([
        apiRequest('/resources/subjects'),
        apiRequest('/resources/trending?limit=3'),
        apiRequest('/resources/recommendations'),
      ]);
      setSubjects(subjData.subjects || []);
      setTrending(trendData.resources || []);
      setRecommendations((recData.resources || []).slice(0, 3));
    } catch {
      // Non-blocking fallback
    }
  }, []);

  const fetchResources = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams({
        q: query,
        subject: selectedSubject,
        department: selectedDepartment,
        semester: selectedSemester,
        type: selectedType,
        sort: sortBy,
        page: String(page),
        limit: '12',
      });
      const data = await apiRequest(`/resources?${params.toString()}`);
      setResources(data.resources || []);
      setTotal(data.total || 0);
      setTotalPages(data.totalPages || 1);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [query, selectedSubject, selectedDepartment, selectedSemester, selectedType, sortBy, page]);

  useEffect(() => {
    fetchSpotlights();
  }, [fetchSpotlights, refreshSignal, user]);

  useEffect(() => {
    fetchResources();
  }, [fetchResources, refreshSignal]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setPage(1);
      setQuery(searchInput);
    }, 260);
    return () => clearTimeout(timer);
  }, [searchInput]);

  function patchResourceInLists(resourceId, updater) {
    setResources((prev) => prev.map((r) => (r._id === resourceId ? updater(r) : r)));
    setTrending((prev) => prev.map((r) => (r._id === resourceId ? updater(r) : r)));
    setRecommendations((prev) => prev.map((r) => (r._id === resourceId ? updater(r) : r)));
    setSelectedResource((prev) => (prev && prev._id === resourceId ? updater(prev) : prev));
  }

  async function handleToggleUpvote(resourceId) {
    if (!user) {
      navigate('/auth');
      return;
    }
    try {
      const data = await toggleResourceUpvote(resourceId);
      patchResourceInLists(resourceId, (item) => ({
        ...item,
        hasUpvoted: data.upvoted,
        upvotesCount: data.upvotesCount,
      }));
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleToggleBookmark(resourceId) {
    if (!user) {
      navigate('/auth');
      return;
    }
    try {
      const data = await toggleResourceBookmark(resourceId);
      patchResourceInLists(resourceId, (item) => ({
        ...item,
        hasBookmarked: data.bookmarked,
      }));
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleDownload(resource) {
    const nextCount = await triggerResourceDownload(resource);
    patchResourceInLists(resource._id, (item) => ({
      ...item,
      downloadsCount: nextCount,
    }));
  }

  function handleResetFilters() {
    setSearchInput('');
    setQuery('');
    setSelectedSubject('All');
    setSelectedDepartment('All');
    setSelectedSemester('All');
    setSelectedType('all');
    setSortBy('trending');
    setPage(1);
  }

  const hasActiveFilters =
    query ||
    selectedSubject !== 'All' ||
    selectedDepartment !== 'All' ||
    selectedSemester !== 'All' ||
    selectedType !== 'all';

  return (
    <div className="container">
      <section className="hero">
        <div className="hero-top">
          <div>
            <h1 className="hero-title">Find &amp; Share Verified Campus Study Materials</h1>
            <p className="hero-subtitle">
              Discover peer-reviewed lecture notes, inline PDF previews, PPT decks, handwritten
              cheat sheets, PYQs, and AI-recommended materials tailored to your semester and
              department.
            </p>
          </div>
          <button type="button" className="btn btn-primary" onClick={() => onOpenUpload('pdf_notes')}>
            <Sparkles size={16} />
            Contribute Notes
          </button>
        </div>

        <div className="hero-search-row">
          <div className="search-input-wrap">
            <Search size={17} />
            <input
              type="search"
              className="input"
              placeholder="Search by title, topic, unit, department, or subject..."
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
            />
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <SlidersHorizontal size={16} color="var(--ink-muted)" />
            <select
              className="select"
              style={{ width: 'auto', minWidth: 165 }}
              value={sortBy}
              onChange={(e) => {
                setSortBy(e.target.value);
                setPage(1);
              }}
              aria-label="Sort study resources"
            >
              <option value="trending">Trending Now</option>
              <option value="popular">Most Upvoted</option>
              <option value="rating">Highest Rated</option>
              <option value="downloads">Most Downloaded</option>
              <option value="recent">Newest First</option>
            </select>
          </div>

          {hasActiveFilters && (
            <button type="button" className="btn btn-secondary" onClick={handleResetFilters}>
              <X size={15} />
              Reset
            </button>
          )}
        </div>
      </section>

      {/* AI Recommendations & Trending Spotlights (when no search/filter active) */}
      {!hasActiveFilters && recommendations.length > 0 && (
        <section className="spotlight-section">
          <div className="section-header-row">
            <h2 className="section-heading">
              <Sparkles size={18} color="var(--primary)" />
              {user
                ? `AI Recommended for You (${user.department} · ${user.semester})`
                : 'AI Recommended Study Picks'}
            </h2>
          </div>
          <div className="mini-card-row">
            {recommendations.map((item) => (
              <div
                key={`rec-${item._id}`}
                className="mini-card"
                onClick={() => setSelectedResource(item)}
              >
                <span className="reason-pill">
                  <Sparkles size={11} />
                  {item.matchReasons?.[0] || item.subject}
                </span>
                <strong style={{ fontSize: '0.94rem', lineHeight: 1.35 }}>{item.title}</strong>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.78rem', color: 'var(--ink-muted)' }}>
                  <span>{item.department} · {item.semester}</span>
                  <span>
                    <ArrowBigUp size={13} style={{ verticalAlign: 'middle' }} /> {item.upvotesCount}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {!hasActiveFilters && trending.length > 0 && (
        <section className="spotlight-section">
          <div className="section-header-row">
            <h2 className="section-heading">
              <Flame size={18} color="var(--amber)" />
              Trending Across Campus
            </h2>
          </div>
          <div className="mini-card-row">
            {trending.map((item) => (
              <div
                key={`trend-${item._id}`}
                className="mini-card"
                onClick={() => setSelectedResource(item)}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 6 }}>
                  <span className="subject-tag">{item.subject}</span>
                  {item.ratingsCount > 0 && (
                    <span style={{ fontSize: '0.78rem', fontWeight: 700, color: '#b45309', display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                      <Star size={12} fill="#f59e0b" color="#f59e0b" />
                      {item.averageRating}
                    </span>
                  )}
                </div>
                <strong style={{ fontSize: '0.94rem', lineHeight: 1.35 }}>{item.title}</strong>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.78rem', color: 'var(--ink-muted)' }}>
                  <span>{item.upvotesCount} upvotes · {item.downloadsCount} downloads</span>
                  <span>{item.semester}</span>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Subject, Department, Semester & Type Filters */}
      <section className="filter-section">
        <div className="pill-strip" aria-label="Subject filters">
          <button
            type="button"
            className={`filter-pill ${selectedSubject === 'All' ? 'active' : ''}`}
            onClick={() => {
              setSelectedSubject('All');
              setPage(1);
            }}
          >
            All Subjects
          </button>
          {subjects
            .filter((s) => s.count > 0 || s.name === selectedSubject)
            .map((subj) => (
              <button
                key={subj.name}
                type="button"
                className={`filter-pill ${selectedSubject === subj.name ? 'active' : ''}`}
                onClick={() => {
                  setSelectedSubject(subj.name);
                  setPage(1);
                }}
              >
                <span>{subj.name}</span>
                <span className="filter-count">{subj.count}</span>
              </button>
            ))}
        </div>

        <div className="toolbar-row">
          <div className="type-tabs" role="tablist" aria-label="Resource types">
            <button
              type="button"
              className={`type-tab ${selectedType === 'all' ? 'active' : ''}`}
              onClick={() => {
                setSelectedType('all');
                setPage(1);
              }}
            >
              All Types
            </button>
            {Object.entries(RESOURCE_TYPE_META).map(([key, meta]) => (
              <button
                key={key}
                type="button"
                className={`type-tab ${selectedType === key ? 'active' : ''}`}
                onClick={() => {
                  setSelectedType(key);
                  setPage(1);
                }}
              >
                {meta.label}
              </button>
            ))}
          </div>

          <div className="select-row">
            <select
              className="select select-compact"
              value={selectedDepartment}
              onChange={(e) => {
                setSelectedDepartment(e.target.value);
                setPage(1);
              }}
              aria-label="Filter by department"
            >
              <option value="All">All Departments</option>
              {DEPARTMENTS.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>

            <select
              className="select select-compact"
              value={selectedSemester}
              onChange={(e) => {
                setSelectedSemester(e.target.value);
                setPage(1);
              }}
              aria-label="Filter by semester"
            >
              <option value="All">All Semesters</option>
              {SEMESTERS.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>

            <span style={{ fontSize: '0.84rem', color: 'var(--ink-muted)' }}>
              <strong>{resources.length}</strong> of <strong>{total}</strong>
            </span>
          </div>
        </div>
      </section>

      {error && <div className="alert alert-error" style={{ marginBottom: 16 }}>{error}</div>}

      {loading ? (
        <div className="empty-state">Loading study resources...</div>
      ) : resources.length === 0 ? (
        <div className="empty-state">
          <h3 style={{ marginTop: 0 }}>No matching study resources found</h3>
          <p style={{ marginBottom: 16 }}>
            Try adjusting your search keywords, semester, or department filters, or share new notes!
          </p>
          <button type="button" className="btn btn-primary" onClick={() => onOpenUpload('pdf_notes')}>
            Upload Resource
          </button>
        </div>
      ) : (
        <>
          <div className="resource-grid">
            {resources.map((resource) => (
              <ResourceCard
                key={resource._id}
                resource={resource}
                onToggleUpvote={handleToggleUpvote}
                onToggleBookmark={handleToggleBookmark}
                onDownload={handleDownload}
                onOpenDetail={setSelectedResource}
              />
            ))}
          </div>

          {totalPages > 1 && (
            <div style={{ display: 'flex', justifyContent: 'center', gap: 10, marginTop: 28 }}>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
              >
                Previous
              </button>
              <span style={{ alignSelf: 'center', fontSize: '0.88rem', color: 'var(--ink-muted)' }}>
                Page {page} of {totalPages}
              </span>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
              </button>
            </div>
          )}
        </>
      )}

      <ResourceDetailModal
        resource={selectedResource}
        user={user}
        onClose={() => setSelectedResource(null)}
        onToggleUpvote={handleToggleUpvote}
        onToggleBookmark={handleToggleBookmark}
        onDownload={handleDownload}
        onResourceUpdated={(updated) => patchResourceInLists(updated._id, () => updated)}
        onRequireAuth={() => {
          setSelectedResource(null);
          navigate('/auth');
        }}
      />
    </div>
  );
}
