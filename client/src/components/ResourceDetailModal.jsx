import { useEffect, useState, useCallback } from 'react';
import {
  ArrowBigUp,
  Bookmark,
  Download,
  ExternalLink,
  Flag,
  X,
  Calendar,
  User as UserIcon,
  FileText,
  Star,
  MessageSquare,
  Eye,
  Trash2,
  Reply,
} from 'lucide-react';
import { apiRequest, getToken } from '../api/client';
import {
  RESOURCE_TYPE_META,
  formatDate,
  formatFileSize,
  formatRelativeTime,
  getPreviewKind,
} from '../utils/resourceMeta';

export default function ResourceDetailModal({
  resource: initialResource,
  user,
  onClose,
  onToggleUpvote,
  onToggleBookmark,
  onDownload,
  onResourceUpdated,
  onRequireAuth,
}) {
  const [resource, setResource] = useState(initialResource);
  const [showPreview, setShowPreview] = useState(true);

  const [reviews, setReviews] = useState([]);
  const [ratingValue, setRatingValue] = useState(5);
  const [reviewComment, setReviewComment] = useState('');
  const [reviewStatus, setReviewStatus] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);

  const [comments, setComments] = useState([]);
  const [commentText, setCommentText] = useState('');
  const [replyTo, setReplyTo] = useState(null);
  const [submittingComment, setSubmittingComment] = useState(false);

  const [showFlagForm, setShowFlagForm] = useState(false);
  const [flagReason, setFlagReason] = useState('');
  const [flagStatus, setFlagStatus] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    setResource(initialResource);
  }, [initialResource]);

  const loadExtras = useCallback(async () => {
    if (!initialResource?._id) return;
    try {
      const [detailRes, reviewsRes, commentsRes] = await Promise.all([
        apiRequest(`/resources/${initialResource._id}`),
        apiRequest(`/resources/${initialResource._id}/reviews`),
        apiRequest(`/resources/${initialResource._id}/comments`),
      ]);
      if (detailRes.resource) {
        setResource(detailRes.resource);
      }
      setReviews(reviewsRes.reviews || []);
      setComments(commentsRes.comments || []);
    } catch {
      // Fallback to initial resource
    }
  }, [initialResource?._id]);

  useEffect(() => {
    if (!initialResource) return;
    setShowPreview(true);
    setReviewStatus('');
    setFlagStatus('');
    setError('');
    setReplyTo(null);
    loadExtras();
  }, [initialResource, loadExtras]);

  if (!resource) return null;

  const meta = RESOURCE_TYPE_META[resource.resourceType] || RESOURCE_TYPE_META.pdf_notes;
  const isLink = resource.resourceType === 'link';
  const previewKind = getPreviewKind(resource);
  const token = getToken();
  const previewUrl = `/api/resources/${resource._id}/preview${
    token ? `?token=${encodeURIComponent(token)}` : ''
  }`;

  async function handleReviewSubmit(e) {
    e.preventDefault();
    if (!user) {
      onRequireAuth();
      return;
    }
    setError('');
    setReviewStatus('');
    setSubmittingReview(true);
    try {
      const data = await apiRequest(`/resources/${resource._id}/reviews`, {
        method: 'POST',
        body: JSON.stringify({ rating: ratingValue, comment: reviewComment }),
      });
      const updated = {
        ...resource,
        averageRating: data.averageRating,
        ratingsCount: data.ratingsCount,
      };
      setResource(updated);
      onResourceUpdated?.(updated);
      setReviewComment('');
      setReviewStatus('Rating and review saved!');
      await loadExtras();
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmittingReview(false);
    }
  }

  async function handleCommentSubmit(e) {
    e.preventDefault();
    if (!user) {
      onRequireAuth();
      return;
    }
    if (!commentText.trim()) return;
    setError('');
    setSubmittingComment(true);
    try {
      const data = await apiRequest(`/resources/${resource._id}/comments`, {
        method: 'POST',
        body: JSON.stringify({
          content: commentText.trim(),
          parentComment: replyTo?._id || null,
        }),
      });
      const updated = { ...resource, commentsCount: data.commentsCount };
      setResource(updated);
      onResourceUpdated?.(updated);
      setCommentText('');
      setReplyTo(null);
      setComments((prev) => [...prev, data.comment]);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmittingComment(false);
    }
  }

  async function handleDeleteComment(commentId) {
    try {
      const data = await apiRequest(`/resources/${resource._id}/comments/${commentId}`, {
        method: 'DELETE',
      });
      setComments((prev) =>
        prev.filter((c) => c._id !== commentId && c.parentComment !== commentId)
      );
      const updated = { ...resource, commentsCount: data.commentsCount };
      setResource(updated);
      onResourceUpdated?.(updated);
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleFlagSubmit(e) {
    e.preventDefault();
    if (!user) {
      onRequireAuth();
      return;
    }
    setError('');
    setFlagStatus('');
    if (!flagReason.trim()) {
      setError('Please explain why this resource should be reviewed.');
      return;
    }

    try {
      const data = await apiRequest(`/resources/${resource._id}/flag`, {
        method: 'POST',
        body: JSON.stringify({ reason: flagReason.trim() }),
      });
      setFlagStatus(data.message || 'Resource flagged for admin review.');
      setFlagReason('');
      setShowFlagForm(false);
    } catch (err) {
      setError(err.message);
    }
  }

  const topLevelComments = comments.filter((c) => !c.parentComment);
  const repliesByParent = comments.reduce((map, c) => {
    if (c.parentComment) {
      const list = map.get(c.parentComment) || [];
      list.push(c);
      map.set(c.parentComment, list);
    }
    return map;
  }, new Map());

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal modal-wide" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <span className={`badge ${meta.badgeClass}`}>{meta.label}</span>
            <span className="subject-tag">{resource.subject}</span>
            {resource.department && <span className="chip-muted">{resource.department}</span>}
            {resource.semester && <span className="chip-muted">{resource.semester}</span>}
            {resource.unit && <span className="chip-muted">{resource.unit}</span>}
            {resource.examYear && (
              <span className="chip-muted">
                {resource.examType ? `${resource.examType} ` : ''}
                {resource.examYear}
              </span>
            )}
          </div>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        <h2 style={{ margin: '0 0 10px', fontSize: '1.38rem', lineHeight: 1.3 }}>
          {resource.title}
        </h2>

        <p style={{ margin: '0 0 16px', color: 'var(--ink-muted)', whiteSpace: 'pre-line' }}>
          {resource.description}
        </p>

        {/* Inline PDF / Image / Text Preview */}
        {previewKind !== 'none' && (
          <div style={{ marginBottom: 18 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
              <strong style={{ fontSize: '0.88rem', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <Eye size={15} color="var(--primary)" />
                Document Preview ({previewKind.toUpperCase()})
              </strong>
              <div style={{ display: 'flex', gap: 8 }}>
                <a
                  href={previewUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn-ghost btn-sm"
                >
                  <ExternalLink size={14} />
                  Open Full Tab
                </a>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setShowPreview((p) => !p)}
                >
                  {showPreview ? 'Hide Preview' : 'Show Preview'}
                </button>
              </div>
            </div>

            {showPreview && (
              <div className="preview-box">
                {previewKind === 'image' ? (
                  <img
                    src={previewUrl}
                    alt={resource.title}
                    className="preview-image"
                  />
                ) : (
                  <iframe
                    src={previewUrl}
                    title={`Preview of ${resource.title}`}
                    className="preview-iframe"
                  />
                )}
              </div>
            )}
          </div>
        )}

        <div
          style={{
            background: 'var(--surface-subtle)',
            border: '1px solid var(--border)',
            borderRadius: 'var(--radius-sm)',
            padding: '12px 14px',
            display: 'grid',
            gap: 8,
            fontSize: '0.85rem',
            marginBottom: 16,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <UserIcon size={15} color="var(--ink-soft)" />
            <span>
              Uploaded by <strong>{resource.uploadedBy?.name || 'Student'}</strong>
              {resource.uploadedBy?.department ? ` (${resource.uploadedBy.department}` : ''}
              {resource.uploadedBy?.semester
                ? `, ${resource.uploadedBy.semester})`
                : resource.uploadedBy?.department
                  ? ')'
                  : ''}
            </span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Calendar size={15} color="var(--ink-soft)" />
            <span>Published on {formatDate(resource.createdAt)}</span>
          </div>
          {resource.originalFileName && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <FileText size={15} color="var(--ink-soft)" />
              <span>
                File: <strong>{resource.originalFileName}</strong> ({formatFileSize(resource.fileSize)})
              </span>
            </div>
          )}
          {isLink && resource.externalUrl && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, wordBreak: 'break-all' }}>
              <ExternalLink size={15} color="var(--ink-soft)" />
              <a
                href={resource.externalUrl}
                target="_blank"
                rel="noopener noreferrer"
                style={{ color: 'var(--primary)', textDecoration: 'underline' }}
              >
                {resource.externalUrl}
              </a>
            </div>
          )}
        </div>

        {error && <div className="alert alert-error" style={{ marginBottom: 12 }}>{error}</div>}
        {flagStatus && <div className="alert alert-success" style={{ marginBottom: 12 }}>{flagStatus}</div>}

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10, marginBottom: 20 }}>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button
              type="button"
              className={`upvote-btn ${resource.hasUpvoted ? 'upvoted' : ''}`}
              onClick={() => onToggleUpvote(resource._id)}
            >
              <ArrowBigUp size={18} fill={resource.hasUpvoted ? 'currentColor' : 'none'} />
              <span>{resource.hasUpvoted ? 'Upvoted' : 'Upvote'} ({resource.upvotesCount || 0})</span>
            </button>

            <button
              type="button"
              className={`bookmark-btn ${resource.hasBookmarked ? 'saved' : ''}`}
              onClick={() => onToggleBookmark?.(resource._id)}
            >
              <Bookmark size={15} fill={resource.hasBookmarked ? 'currentColor' : 'none'} />
              <span>{resource.hasBookmarked ? 'Bookmarked' : 'Bookmark'}</span>
            </button>

            <button
              type="button"
              className="btn btn-primary"
              onClick={() => onDownload(resource)}
            >
              {isLink ? (
                <>
                  <ExternalLink size={16} />
                  Visit Resource ({resource.downloadsCount || 0})
                </>
              ) : (
                <>
                  <Download size={16} />
                  Download ({resource.downloadsCount || 0})
                </>
              )}
            </button>
          </div>

          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => {
              if (!user) {
                onRequireAuth();
                return;
              }
              setShowFlagForm((prev) => !prev);
            }}
          >
            <Flag size={14} />
            Report Content
          </button>
        </div>

        {showFlagForm && (
          <form onSubmit={handleFlagSubmit} style={{ marginBottom: 18, padding: 12, borderRadius: 8, background: 'var(--surface-subtle)', border: '1px solid var(--border)' }}>
            <div className="field">
              <label htmlFor="flag-reason">Reason for reporting to Admin</label>
              <textarea
                id="flag-reason"
                className="textarea"
                rows={2}
                placeholder="e.g., Broken link, irrelevant spam, wrong subject, or inappropriate material..."
                value={flagReason}
                onChange={(e) => setFlagReason(e.target.value)}
                required
              />
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 8 }}>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setShowFlagForm(false)}>
                Cancel
              </button>
              <button type="submit" className="btn btn-danger btn-sm">
                Submit Report
              </button>
            </div>
          </form>
        )}

        {/* Rating & Review System */}
        <section style={{ paddingTop: 16, borderTop: '1px solid var(--border)', marginBottom: 20 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10, flexWrap: 'wrap', gap: 8 }}>
            <h3 style={{ margin: 0, fontSize: '1.02rem', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <Star size={17} fill="#f59e0b" color="#f59e0b" />
              Ratings &amp; Reviews
              <span style={{ fontSize: '0.86rem', color: 'var(--ink-muted)', fontWeight: 500 }}>
                {resource.ratingsCount > 0
                  ? `${resource.averageRating} / 5 (${resource.ratingsCount} review${resource.ratingsCount === 1 ? '' : 's'})`
                  : 'No ratings yet'}
              </span>
            </h3>
          </div>

          {reviewStatus && <div className="alert alert-success" style={{ marginBottom: 10 }}>{reviewStatus}</div>}

          <form onSubmit={handleReviewSubmit} style={{ display: 'grid', gap: 8, marginBottom: 14 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <span style={{ fontSize: '0.84rem', fontWeight: 600 }}>Your Rating:</span>
              <div className="star-row">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    className={`star-btn ${star <= ratingValue ? 'filled' : ''}`}
                    onClick={() => setRatingValue(star)}
                    aria-label={`Rate ${star} stars`}
                  >
                    <Star size={20} fill={star <= ratingValue ? 'currentColor' : 'none'} />
                  </button>
                ))}
              </div>
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <input
                className="input"
                placeholder={user ? 'Share helpful feedback about these notes...' : 'Sign in to rate and review'}
                value={reviewComment}
                onChange={(e) => setReviewComment(e.target.value)}
              />
              <button type="submit" className="btn btn-secondary" disabled={submittingReview}>
                {submittingReview ? 'Saving...' : 'Submit Rating'}
              </button>
            </div>
          </form>

          {reviews.length > 0 && (
            <div style={{ display: 'grid', gap: 8 }}>
              {reviews.map((rev) => (
                <div key={rev._id} className="comment-item">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                    <strong style={{ fontSize: '0.84rem' }}>{rev.user?.name || 'Student'}</strong>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3, color: '#b45309', fontSize: '0.8rem', fontWeight: 700 }}>
                      <Star size={13} fill="#f59e0b" color="#f59e0b" />
                      {rev.rating}/5
                    </span>
                  </div>
                  {rev.comment && (
                    <p style={{ margin: '4px 0 0', fontSize: '0.84rem', color: 'var(--ink-muted)' }}>
                      {rev.comment}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Discussion & Comments Section */}
        <section style={{ paddingTop: 16, borderTop: '1px solid var(--border)' }}>
          <h3 style={{ margin: '0 0 12px', fontSize: '1.02rem', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <MessageSquare size={17} color="var(--primary)" />
            Discussion &amp; Comments ({comments.length})
          </h3>

          <form onSubmit={handleCommentSubmit} style={{ marginBottom: 14 }}>
            {replyTo && (
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '0.8rem', padding: '5px 10px', background: 'var(--primary-soft)', borderRadius: 6, marginBottom: 6 }}>
                <span>Replying to <strong>{replyTo.user?.name}</strong></span>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setReplyTo(null)}>
                  Cancel
                </button>
              </div>
            )}
            <div style={{ display: 'flex', gap: 8 }}>
              <input
                className="input"
                placeholder={user ? 'Ask a question or leave a helpful comment...' : 'Sign in to join the discussion'}
                value={commentText}
                onChange={(e) => setCommentText(e.target.value)}
              />
              <button type="submit" className="btn btn-primary" disabled={submittingComment}>
                {submittingComment ? 'Posting...' : 'Post'}
              </button>
            </div>
          </form>

          {topLevelComments.length === 0 ? (
            <div style={{ fontSize: '0.84rem', color: 'var(--ink-soft)' }}>
              No comments yet. Ask a question or start a study discussion!
            </div>
          ) : (
            <div style={{ display: 'grid', gap: 10 }}>
              {topLevelComments.map((c) => {
                const replies = repliesByParent.get(c._id) || [];
                const canDelete = user && (user._id === c.user?._id || user.role === 'admin');
                return (
                  <div key={c._id}>
                    <div className="comment-item">
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                        <span style={{ fontSize: '0.83rem' }}>
                          <strong>{c.user?.name || 'Student'}</strong>{' '}
                          <span style={{ color: 'var(--ink-soft)' }}>· {formatRelativeTime(c.createdAt)}</span>
                        </span>
                        <div style={{ display: 'flex', gap: 4 }}>
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            onClick={() => {
                              if (!user) {
                                onRequireAuth();
                                return;
                              }
                              setReplyTo(c);
                            }}
                          >
                            <Reply size={13} />
                            Reply
                          </button>
                          {canDelete && (
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm"
                              onClick={() => handleDeleteComment(c._id)}
                              title="Delete comment"
                            >
                              <Trash2 size={13} color="var(--danger)" />
                            </button>
                          )}
                        </div>
                      </div>
                      <p style={{ margin: '5px 0 0', fontSize: '0.86rem' }}>{c.content}</p>
                    </div>

                    {replies.map((rep) => {
                      const canDelReply = user && (user._id === rep.user?._id || user.role === 'admin');
                      return (
                        <div key={rep._id} className="comment-item comment-reply">
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <span style={{ fontSize: '0.82rem' }}>
                              <strong>{rep.user?.name || 'Student'}</strong>{' '}
                              <span style={{ color: 'var(--ink-soft)' }}>· {formatRelativeTime(rep.createdAt)}</span>
                            </span>
                            {canDelReply && (
                              <button
                                type="button"
                                className="btn btn-ghost btn-sm"
                                onClick={() => handleDeleteComment(rep._id)}
                              >
                                <Trash2 size={13} color="var(--danger)" />
                              </button>
                            )}
                          </div>
                          <p style={{ margin: '4px 0 0', fontSize: '0.84rem' }}>{rep.content}</p>
                        </div>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
