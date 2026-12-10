import { useState } from 'react';
import {
  ArrowBigUp,
  Download,
  ExternalLink,
  Flag,
  X,
  Calendar,
  User as UserIcon,
  FileText,
} from 'lucide-react';
import { apiRequest } from '../api/client';
import { RESOURCE_TYPE_META, formatDate, formatFileSize } from '../utils/resourceMeta';

export default function ResourceDetailModal({
  resource,
  user,
  onClose,
  onToggleUpvote,
  onDownload,
  onRequireAuth,
}) {
  const [showFlagForm, setShowFlagForm] = useState(false);
  const [flagReason, setFlagReason] = useState('');
  const [flagStatus, setFlagStatus] = useState('');
  const [flagError, setFlagError] = useState('');
  const [submittingFlag, setSubmittingFlag] = useState(false);

  if (!resource) return null;

  const meta = RESOURCE_TYPE_META[resource.resourceType] || RESOURCE_TYPE_META.pdf_notes;
  const isLink = resource.resourceType === 'link';

  async function handleFlagSubmit(e) {
    e.preventDefault();
    if (!user) {
      onRequireAuth();
      return;
    }
    setFlagError('');
    setFlagStatus('');
    if (!flagReason.trim()) {
      setFlagError('Please explain why this resource should be reviewed.');
      return;
    }

    setSubmittingFlag(true);
    try {
      const data = await apiRequest(`/resources/${resource._id}/flag`, {
        method: 'POST',
        body: JSON.stringify({ reason: flagReason.trim() }),
      });
      setFlagStatus(data.message || 'Resource flagged for admin review.');
      setFlagReason('');
      setShowFlagForm(false);
    } catch (err) {
      setFlagError(err.message);
    } finally {
      setSubmittingFlag(false);
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <span className={`badge ${meta.badgeClass}`}>{meta.label}</span>
            <span className="subject-tag">{resource.subject}</span>
          </div>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        <h2 style={{ margin: '0 0 10px', fontSize: '1.35rem', lineHeight: 1.3 }}>
          {resource.title}
        </h2>

        <p style={{ margin: '0 0 18px', color: 'var(--ink-muted)', whiteSpace: 'pre-line' }}>
          {resource.description}
        </p>

        <div
          style={{
            background: 'var(--surface-subtle)',
            border: '1px solid var(--border)',
            borderRadius: 'var(--radius-sm)',
            padding: '12px 14px',
            display: 'grid',
            gap: 8,
            fontSize: '0.85rem',
            marginBottom: 18,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <UserIcon size={15} color="var(--ink-soft)" />
            <span>
              Uploaded by <strong>{resource.uploadedBy?.name || 'Student'}</strong>
              {resource.uploadedBy?.department ? ` (${resource.uploadedBy.department}` : ''}
              {resource.uploadedBy?.semester ? `, ${resource.uploadedBy.semester})` : resource.uploadedBy?.department ? ')' : ''}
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

        {flagStatus && <div className="alert alert-success" style={{ marginBottom: 14 }}>{flagStatus}</div>}

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
          <div style={{ display: 'flex', gap: 10 }}>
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
          <form onSubmit={handleFlagSubmit} style={{ marginTop: 16, paddingTop: 14, borderTop: '1px solid var(--border)' }}>
            {flagError && <div className="alert alert-error" style={{ marginBottom: 10 }}>{flagError}</div>}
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
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 10 }}>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setShowFlagForm(false)}>
                Cancel
              </button>
              <button type="submit" className="btn btn-danger btn-sm" disabled={submittingFlag}>
                {submittingFlag ? 'Submitting...' : 'Submit Report'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
