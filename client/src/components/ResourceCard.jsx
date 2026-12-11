import {
  ArrowBigUp,
  Bookmark,
  Download,
  ExternalLink,
  FileText,
  FileSpreadsheet,
  PenTool,
  ClipboardList,
  Link2,
  Eye,
  Star,
  MessageSquare,
} from 'lucide-react';
import { RESOURCE_TYPE_META, formatDate, formatFileSize, getPreviewKind } from '../utils/resourceMeta';

function TypeIcon({ type }) {
  switch (type) {
    case 'ppt':
      return <FileSpreadsheet size={13} />;
    case 'handwritten_notes':
      return <PenTool size={13} />;
    case 'pyq':
      return <ClipboardList size={13} />;
    case 'link':
      return <Link2 size={13} />;
    case 'pdf_notes':
    default:
      return <FileText size={13} />;
  }
}

export default function ResourceCard({
  resource,
  onToggleUpvote,
  onToggleBookmark,
  onDownload,
  onOpenDetail,
}) {
  const meta = RESOURCE_TYPE_META[resource.resourceType] || RESOURCE_TYPE_META.pdf_notes;
  const isLink = resource.resourceType === 'link';
  const canPreview = getPreviewKind(resource) !== 'none';

  return (
    <article className="card">
      <div className="card-meta-top">
        <span className={`badge ${meta.badgeClass}`}>
          <TypeIcon type={resource.resourceType} />
          {meta.label}
        </span>

        <button
          type="button"
          className={`bookmark-btn ${resource.hasBookmarked ? 'saved' : ''}`}
          onClick={() => onToggleBookmark?.(resource._id)}
          title={resource.hasBookmarked ? 'Remove bookmark' : 'Save to bookmarks'}
        >
          <Bookmark size={13} fill={resource.hasBookmarked ? 'currentColor' : 'none'} />
          <span>{resource.hasBookmarked ? 'Saved' : 'Save'}</span>
        </button>
      </div>

      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
        <span className="subject-tag">{resource.subject}</span>
        {resource.department && <span className="chip-muted">{resource.department}</span>}
        {resource.semester && <span className="chip-muted">{resource.semester}</span>}
        {resource.unit && <span className="chip-muted">{resource.unit}</span>}
        {resource.examYear && <span className="chip-muted">{resource.examYear}</span>}
      </div>

      <h3 className="card-title" onClick={() => onOpenDetail(resource)}>
        {resource.title}
      </h3>

      <p className="card-desc">{resource.description}</p>

      <div className="card-author">
        <span>
          By <strong>{resource.uploadedBy?.name || 'Student'}</strong>
        </span>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 10 }}>
          {resource.ratingsCount > 0 && (
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3, color: '#b45309', fontWeight: 600 }}>
              <Star size={13} fill="#f59e0b" color="#f59e0b" />
              {resource.averageRating} ({resource.ratingsCount})
            </span>
          )}
          <span>
            {resource.fileSize ? formatFileSize(resource.fileSize) : formatDate(resource.createdAt)}
          </span>
        </span>
      </div>

      <div className="card-footer">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <button
            type="button"
            className={`upvote-btn ${resource.hasUpvoted ? 'upvoted' : ''}`}
            onClick={() => onToggleUpvote(resource._id)}
            title={resource.hasUpvoted ? 'Remove upvote' : 'Upvote helpful resource'}
          >
            <ArrowBigUp size={17} fill={resource.hasUpvoted ? 'currentColor' : 'none'} />
            <span>{resource.upvotesCount || 0}</span>
          </button>

          <span className="stat-chip" title={isLink ? 'Visits' : 'Downloads'}>
            <Download size={14} />
            {resource.downloadsCount || 0}
          </span>

          <span className="stat-chip" title="Comments">
            <MessageSquare size={14} />
            {resource.commentsCount || 0}
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => onOpenDetail(resource)}
            title={canPreview ? 'Preview & Reviews' : 'View details'}
          >
            <Eye size={14} />
            {canPreview ? 'Preview' : 'Details'}
          </button>

          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => onDownload(resource)}
          >
            {isLink ? (
              <>
                <ExternalLink size={14} />
                Open
              </>
            ) : (
              <>
                <Download size={14} />
                Download
              </>
            )}
          </button>
        </div>
      </div>
    </article>
  );
}
