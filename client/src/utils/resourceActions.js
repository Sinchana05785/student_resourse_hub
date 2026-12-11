import { apiRequest, getToken } from '../api/client';

export async function toggleResourceUpvote(resourceId) {
  return apiRequest(`/resources/${resourceId}/upvote`, { method: 'POST' });
}

export async function toggleResourceBookmark(resourceId) {
  return apiRequest(`/resources/${resourceId}/bookmark`, { method: 'POST' });
}

export async function triggerResourceDownload(resource) {
  if (resource.resourceType === 'link' && resource.externalUrl) {
    window.open(resource.externalUrl, '_blank', 'noopener,noreferrer');
    try {
      const data = await apiRequest(`/resources/${resource._id}/visit`, { method: 'POST' });
      return data.downloadsCount;
    } catch {
      return (resource.downloadsCount || 0) + 1;
    }
  }

  const token = getToken();
  const link = document.createElement('a');
  link.href = `/api/resources/${resource._id}/download${
    token ? `?token=${encodeURIComponent(token)}` : ''
  }`;
  link.download = resource.originalFileName || 'study-resource';
  document.body.appendChild(link);
  link.click();
  link.remove();

  return (resource.downloadsCount || 0) + 1;
}
