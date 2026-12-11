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

export const DEPARTMENTS = ['CSE', 'ISE', 'ECE', 'AIML', 'ME', 'Civil', 'General'];

export const SEMESTERS = [
  'Semester 1',
  'Semester 2',
  'Semester 3',
  'Semester 4',
  'Semester 5',
  'Semester 6',
  'Semester 7',
  'Semester 8',
];

export const UNITS = [
  'Unit 1',
  'Unit 2',
  'Unit 3',
  'Unit 4',
  'Unit 5',
  'Important Questions',
  'Revision Notes',
  'Full Syllabus',
];

export const EXAM_TYPES = ['End-Sem', 'Mid-Sem', 'Model Paper', 'Quiz'];

export function getPreviewKind(resource) {
  if (!resource || !resource.filePath) return 'none';
  const mime = (resource.mimeType || '').toLowerCase();
  const name = (resource.originalFileName || resource.filePath || '').toLowerCase();
  if (mime.includes('pdf') || name.endsWith('.pdf')) return 'pdf';
  if (mime.startsWith('image/') || /\.(png|jpe?g|webp)$/.test(name)) return 'image';
  if (mime.startsWith('text/') || /\.(txt|md)$/.test(name)) return 'text';
  return 'none';
}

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

export function formatRelativeTime(isoString) {
  if (!isoString) return '';
  const diffMs = Date.now() - new Date(isoString).getTime();
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return formatDate(isoString);
}
