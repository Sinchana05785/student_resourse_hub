import { useEffect, useState } from 'react';
import { Award, Medal, Star, Trophy } from 'lucide-react';
import { apiRequest } from '../api/client';

export default function LeaderboardPage({ refreshSignal }) {
  const [contributors, setContributors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    apiRequest('/resources/leaderboard')
      .then((data) => {
        if (active) setContributors(data.contributors || []);
      })
      .catch((err) => {
        if (active) setError(err.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [refreshSignal]);

  return (
    <div className="container">
      <section className="hero">
        <div className="hero-top">
          <div>
            <h1 className="hero-title" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <Trophy size={28} color="var(--amber)" />
              Contribution Leaderboard &amp; Achievement Badges
            </h1>
            <p className="hero-subtitle">
              Recognizing students who elevate collaborative learning with high-quality notes,
              question papers, and helpful study resources.
            </p>
          </div>
        </div>

        <div className="stats-grid" style={{ marginTop: 18, marginBottom: 0 }}>
          <div className="stat-card">
            <span className="achievement-badge bronze">
              <Award size={14} /> Beginner Contributor
            </span>
            <p style={{ margin: '8px 0 0', fontSize: '0.82rem', color: 'var(--ink-muted)' }}>
              Publish your first approved study resource.
            </p>
          </div>
          <div className="stat-card">
            <span className="achievement-badge silver">
              <Medal size={14} /> Active Contributor
            </span>
            <p style={{ margin: '8px 0 0', fontSize: '0.82rem', color: 'var(--ink-muted)' }}>
              Share 3 or more approved study materials.
            </p>
          </div>
          <div className="stat-card">
            <span className="achievement-badge gold">
              <Trophy size={14} /> Top Contributor
            </span>
            <p style={{ margin: '8px 0 0', fontSize: '0.82rem', color: 'var(--ink-muted)' }}>
              Reach 5+ uploads, 10+ upvotes, or 100+ downloads.
            </p>
          </div>
          <div className="stat-card">
            <span className="achievement-badge teal">
              <Star size={14} /> Exam Helper
            </span>
            <p style={{ margin: '8px 0 0', fontSize: '0.82rem', color: 'var(--ink-muted)' }}>
              Contribute previous-year question papers.
            </p>
          </div>
        </div>
      </section>

      {error && <div className="alert alert-error" style={{ marginBottom: 16 }}>{error}</div>}

      <div className="panel">
        <div className="panel-header">
          <strong>Top Student Contributors</strong>
          <span style={{ fontSize: '0.84rem', color: 'var(--ink-muted)' }}>
            {contributors.length} ranked contributor{contributors.length === 1 ? '' : 's'}
          </span>
        </div>

        {loading ? (
          <div style={{ padding: 28, textAlign: 'center', color: 'var(--ink-muted)' }}>
            Calculating leaderboard rankings...
          </div>
        ) : contributors.length === 0 ? (
          <div style={{ padding: 32, textAlign: 'center', color: 'var(--ink-muted)' }}>
            No approved contributions yet.
          </div>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Rank</th>
                  <th>Contributor</th>
                  <th>Uploads</th>
                  <th>Upvotes</th>
                  <th>Downloads</th>
                  <th>Avg Rating</th>
                  <th>Score</th>
                  <th>Badges Earned</th>
                </tr>
              </thead>
              <tbody>
                {contributors.map((entry, idx) => (
                  <tr key={entry.user._id}>
                    <td>
                      <strong style={{ fontSize: '1rem', color: idx < 3 ? 'var(--amber)' : 'var(--ink)' }}>
                        #{idx + 1}
                      </strong>
                    </td>
                    <td>
                      <div style={{ fontWeight: 600 }}>{entry.user.name}</div>
                      <div style={{ fontSize: '0.78rem', color: 'var(--ink-soft)' }}>
                        {entry.user.department} · {entry.user.semester}
                      </div>
                    </td>
                    <td>{entry.approvedUploads}</td>
                    <td>{entry.totalUpvotes}</td>
                    <td>{entry.totalDownloads}</td>
                    <td>
                      {entry.averageRating > 0 ? (
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                          <Star size={13} fill="#f59e0b" color="#f59e0b" />
                          {entry.averageRating}
                        </span>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td>
                      <strong>{entry.score}</strong>
                    </td>
                    <td>
                      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                        {entry.badges.map((b) => (
                          <span key={b.id} className={`achievement-badge ${b.tier}`} title={b.description}>
                            {b.name}
                          </span>
                        ))}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
