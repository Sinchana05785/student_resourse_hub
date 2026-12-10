import { useEffect, useState, useCallback } from 'react';
import { Search, SlidersHorizontal, Sparkles, X } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { apiRequest } from '../api/client';
import { useAuth } from '../context/AuthContext';
import ResourceCard from '../components/ResourceCard';
import ResourceDetailModal from '../components/ResourceDetailModal';
import { RESOURCE_TYPE_META } from '../utils/resourceMeta';

export default function ExplorePage({ refreshSignal, onOpenUpload }) {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [resources, setResources] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  const [searchInput, setSearchInput] = useState('');
  const [query, setQuery] = useState('');
  const [selectedSubject, setSelectedSubject] = useState('All');
  const [selectedType, setSelectedType] = useState('all');
  const [sortBy, setSortBy] = useState('popular');

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedResource, setSelectedResource] = useState(null);

  const fetchSubjects = useCallback(async () => {
    try {
      const data = await apiRequest('/resources/subjects');
      setSubjects(data.subjects || []);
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
  }, [query, selectedSubject, selectedType, sortBy, page]);

  useEffect(() => {
    fetchSubjects();
  }, [fetchSubjects, refreshSignal]);

  useEffect(() => {
    fetchResources();
  }, [fetchResources, refreshSignal]);

  // Debounce search input smoothly
  useEffect(() => {
    const timer = setTimeout(() => {
      setPage(1);
      setQuery(searchInput);
    }, 260);
    return () => clearTimeout(timer);
  }, [searchInput]);

  async function handleToggleUpvote(resourceId) {
    if (!user) {
      navigate('/auth');
      return;
    }

    try {
      const data = await apiRequest(`/resources/${resourceId}/upvote`, { method: 'POST' });
      setResources((prev) =>
        prev.map((item) =>
          item._id === resourceId
            ? { ...item, hasUpvoted: data.upvoted, upvotesCount: data.upvotesCount }
            : item
        )
      );
      setSelectedResource((prev) =>
        prev && prev._id === resourceId
          ? { ...prev, hasUpvoted: data.upvoted, upvotesCount: data.upvotesCount }
          : prev
      );
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleDownload(resource) {
    if (resource.resourceType === 'link' && resource.externalUrl) {
      window.open(resource.externalUrl, '_blank', 'noopener,noreferrer');
      try {
        const data = await apiRequest(`/resources/${resource._id}/visit`, { method: 'POST' });
        setResources((prev) =>
          prev.map((r) =>
            r._id === resource._id ? { ...r, downloadsCount: data.downloadsCount } : r
          )
        );
        setSelectedResource((prev) =>
          prev && prev._id === resource._id
            ? { ...prev, downloadsCount: data.downloadsCount }
            : prev
        );
      } catch {
        // Ignore metric update failure
      }
      return;
    }

    // Trigger file download cleanly and increment local count
    const link = document.createElement('a');
    link.href = `/api/resources/${resource._id}/download`;
    link.download = resource.originalFileName || 'study-resource';
    document.body.appendChild(link);
    link.click();
    link.remove();

    setResources((prev) =>
      prev.map((r) =>
        r._id === resource._id ? { ...r, downloadsCount: (r.downloadsCount || 0) + 1 } : r
      )
    );
    setSelectedResource((prev) =>
      prev && prev._id === resource._id
        ? { ...prev, downloadsCount: (prev.downloadsCount || 0) + 1 }
        : prev
    );
  }

  function handleResetFilters() {
    setSearchInput('');
    setQuery('');
    setSelectedSubject('All');
    setSelectedType('all');
    setSortBy('popular');
    setPage(1);
  }

  return (
    <div className="container">
      <section className="hero">
        <div className="hero-top">
          <div>
            <h1 className="hero-title">Find &amp; Share Verified Campus Study Materials</h1>
            <p className="hero-subtitle">
              Discover peer-reviewed lecture notes, PPT decks, handwritten cheat sheets,
              previous-year question papers, and curated academic links organized by subject.
            </p>
          </div>
          <button type="button" className="btn btn-primary" onClick={onOpenUpload}>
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
              placeholder="Search by title, topic, keyword, or subject (e.g., Dijkstra, Normalization, OS PYQ)..."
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
              <option value="popular">Most Upvoted</option>
              <option value="downloads">Most Downloaded</option>
              <option value="recent">Newest First</option>
            </select>
          </div>

          {(query || selectedSubject !== 'All' || selectedType !== 'all') && (
            <button type="button" className="btn btn-secondary" onClick={handleResetFilters}>
              <X size={15} />
              Reset
            </button>
          )}
        </div>
      </section>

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

          <span style={{ fontSize: '0.84rem', color: 'var(--ink-muted)' }}>
            Showing <strong>{resources.length}</strong> of <strong>{total}</strong> resources
          </span>
        </div>
      </section>

      {error && <div className="alert alert-error" style={{ marginBottom: 16 }}>{error}</div>}

      {loading ? (
        <div className="empty-state">Loading study resources...</div>
      ) : resources.length === 0 ? (
        <div className="empty-state">
          <h3 style={{ marginTop: 0 }}>No matching study resources found</h3>
          <p style={{ marginBottom: 16 }}>
            Try adjusting your search keywords, clearing subject filters, or be the first to upload
            notes for this topic!
          </p>
          <button type="button" className="btn btn-primary" onClick={onOpenUpload}>
            Upload First Resource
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
        onDownload={handleDownload}
        onRequireAuth={() => {
          setSelectedResource(null);
          navigate('/auth');
        }}
      />
    </div>
  );
}
