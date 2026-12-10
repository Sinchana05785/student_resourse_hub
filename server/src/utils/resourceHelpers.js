const Vote = require('../models/Vote');

const DEFAULT_SUBJECTS = [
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

function isValidHttpUrl(value) {
  if (!value || typeof value !== 'string') return false;
  try {
    const parsed = new URL(value.trim());
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

async function attachUserVoteStatus(resources, userId) {
  if (!resources.length) return [];
  const plainList = resources.map((doc) => (typeof doc.toJSON === 'function' ? doc.toJSON() : { ...doc }));

  if (!userId) {
    return plainList.map((item) => ({ ...item, hasUpvoted: false }));
  }

  const ids = plainList.map((item) => item._id);
  const votes = await Vote.find({ user: userId, resource: { $in: ids } }).select('resource').lean();
  const votedSet = new Set(votes.map((v) => v.resource.toString()));

  return plainList.map((item) => ({
    ...item,
    hasUpvoted: votedSet.has(item._id.toString()),
  }));
}

module.exports = {
  DEFAULT_SUBJECTS,
  isValidHttpUrl,
  attachUserVoteStatus,
};
