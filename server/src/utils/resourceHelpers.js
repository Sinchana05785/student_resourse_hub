const fs = require('fs');
const crypto = require('crypto');
const Vote = require('../models/Vote');
const Bookmark = require('../models/Bookmark');
const Notification = require('../models/Notification');
const User = require('../models/User');
const SystemSetting = require('../models/SystemSetting');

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

const DEPARTMENTS = ['CSE', 'ISE', 'ECE', 'AIML', 'ME', 'Civil', 'General'];

const SEMESTERS = [
  'Semester 1',
  'Semester 2',
  'Semester 3',
  'Semester 4',
  'Semester 5',
  'Semester 6',
  'Semester 7',
  'Semester 8',
];

const UNITS = [
  'Unit 1',
  'Unit 2',
  'Unit 3',
  'Unit 4',
  'Unit 5',
  'Important Questions',
  'Revision Notes',
  'Full Syllabus',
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

function computeFileHash(absoluteFilePath) {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash('sha256');
    const stream = fs.createReadStream(absoluteFilePath);
    stream.on('data', (chunk) => hash.update(chunk));
    stream.on('end', () => resolve(hash.digest('hex')));
    stream.on('error', reject);
  });
}

async function attachUserVoteStatus(resources, userId) {
  if (!resources.length) return [];
  const plainList = resources.map((doc) => (typeof doc.toJSON === 'function' ? doc.toJSON() : { ...doc }));

  if (!userId) {
    return plainList.map((item) => ({ ...item, hasUpvoted: false, hasBookmarked: false }));
  }

  const ids = plainList.map((item) => item._id);
  const [votes, bookmarks] = await Promise.all([
    Vote.find({ user: userId, resource: { $in: ids } }).select('resource').lean(),
    Bookmark.find({ user: userId, resource: { $in: ids } }).select('resource').lean(),
  ]);

  const votedSet = new Set(votes.map((v) => v.resource.toString()));
  const bookmarkedSet = new Set(bookmarks.map((b) => b.resource.toString()));

  return plainList.map((item) => ({
    ...item,
    hasUpvoted: votedSet.has(item._id.toString()),
    hasBookmarked: bookmarkedSet.has(item._id.toString()),
  }));
}

function computeBadges({ approvedUploads = 0, totalUpvotes = 0, totalDownloads = 0, pyqCount = 0 }) {
  const badges = [];
  if (approvedUploads >= 1) {
    badges.push({
      id: 'beginner',
      name: 'Beginner Contributor',
      description: 'Published your first approved study resource',
      tier: 'bronze',
    });
  }
  if (approvedUploads >= 3) {
    badges.push({
      id: 'active',
      name: 'Active Contributor',
      description: 'Shared 3 or more approved study materials',
      tier: 'silver',
    });
  }
  if (approvedUploads >= 5 || totalUpvotes >= 10 || totalDownloads >= 100) {
    badges.push({
      id: 'top',
      name: 'Top Contributor',
      description: 'High-impact contributor with 5+ uploads or strong community engagement',
      tier: 'gold',
    });
  }
  if (pyqCount >= 1) {
    badges.push({
      id: 'exam_helper',
      name: 'Exam Helper',
      description: 'Contributed previous-year question papers or exam prep material',
      tier: 'teal',
    });
  }
  return badges;
}

async function createNotification({ recipient, actor = null, type, title, message, resource = null }) {
  if (!recipient) return null;
  if (actor && recipient.toString() === actor.toString()) return null;
  return Notification.create({
    recipient,
    actor,
    type,
    title,
    message,
    resource,
  });
}

async function notifyMatchingStudents(resource, actorId) {
  try {
    const query = {
      isSuspended: false,
      _id: { $ne: actorId },
      $or: [
        { department: resource.department },
        { semester: resource.semester },
        { preferredSubjects: resource.subject },
      ],
    };
    const targets = await User.find(query).select('_id').limit(40).lean();
    if (!targets.length) return;

    await Notification.insertMany(
      targets.map((t) => ({
        recipient: t._id,
        actor: actorId,
        type: 'new_upload',
        title: `New ${resource.subject} resource`,
        message: `"${resource.title}" was published for ${resource.department} · ${resource.semester}.`,
        resource: resource._id,
      }))
    );
  } catch (err) {
    console.error('Notify matching students error:', err);
  }
}

async function getRequireAdminApproval() {
  const doc = await SystemSetting.findOne({ key: 'requireAdminApproval' }).lean();
  if (!doc) return true;
  return Boolean(doc.value);
}

module.exports = {
  DEFAULT_SUBJECTS,
  DEPARTMENTS,
  SEMESTERS,
  UNITS,
  isValidHttpUrl,
  computeFileHash,
  attachUserVoteStatus,
  computeBadges,
  createNotification,
  notifyMatchingStudents,
  getRequireAdminApproval,
};
