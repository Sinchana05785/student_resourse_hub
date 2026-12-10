export const RESOURCE_TYPE_META = {
  pdf_notes: { label: 'PDF Notes', badgeClass: 'badge-pdf' },
  ppt: { label: 'PPT Slides', badgeClass: 'badge-ppt' },
  handwritten_notes: { label: 'Handwritten Notes', badgeClass: 'badge-handwritten' },
  pyq: { label: 'Question Paper (PYQ)', badgeClass: 'badge-pyq' },
  link: { label: 'Educational Link', badgeClass: 'badge-link' },
};

export const SUBJECT_SUGGESTIONS = [
  'Data Structures & Algorithms',
  'Database Management Systems',
  'Operating Systems',
  'Computer Networks',
  'Software Engineering',
  'Discrete Mathematics',
  'Machine Learning',
  'Web Development',
  'Electronics & Digital Logic',
  'Other',
];

export function formatFileSize(bytes) {
  if (!bytes) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function formatDate(isoString) {
  if (!isoString) return '';
  return new Date(isoString).toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}
