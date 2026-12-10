import {
  ArrowBigUp,
  Download,
  ExternalLink,
  FileText,
  FileSpreadsheet,
  PenTool,
  ClipboardList,
  Link2,
  Eye,
} from 'lucide-react';
import { RESOURCE_TYPE_META, formatDate, formatFileSize } from '../utils/resourceMeta';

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

export default function ResourceCard({ resource, onToggleUpvote, onDownload, onOpenDetail }) {
  const meta = RESOURCE_TYPE_META[resource.resourceType] || RESOURCE_TYPE_META.pdf_notes;
  const isLink = resource.resourceType === 'link';

  return (
    <article className="card">
      <div className="card-meta-top">
        <span className={`badge ${meta.badgeClass}`}>
          <TypeIcon type={resource.resourceType} />
          {meta.label}
        </span>
        <span className="subject-tag">{resource.subject}</span>
      </div>

      <h3 className="card-title" onClick={() => onOpenDetail(resource)}>
        {resource.title}
      </h3>

      <p className="card-desc">{resource.description}</p>

      <div className="card-author">
        <span>
          By <strong>{resource.uploadedBy?.name || 'Student'}</strong>
          {resource.uploadedBy?.semester ? ` · ${resource.uploadedBy.semester}` : ''}
        </span>
        <span>
          {resource.fileSize ? formatFileSize(resource.fileSize) : formatDate(resource.createdAt)}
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
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => onOpenDetail(resource)}
            title="View details"
          >
            <Eye size={14} />
            Details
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
