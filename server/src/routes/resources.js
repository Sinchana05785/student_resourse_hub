const path = require('path');
const fs = require('fs');
const express = require('express');
const mongoose = require('mongoose');
const Resource = require('../models/Resource');
const { RESOURCE_TYPES } = require('../models/Resource');
const Vote = require('../models/Vote');
const Bookmark = require('../models/Bookmark');
const Review = require('../models/Review');
const Comment = require('../models/Comment');
const ActivityLog = require('../models/ActivityLog');
const { authenticate, optionalAuth } = require('../middleware/auth');
const { upload, UPLOAD_DIR, removeStoredFile } = require('../middleware/upload');
const {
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
} = require('../utils/resourceHelpers');

const router = express.Router();

function escapeRegex(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function getSortOrder(sortKey) {
  switch (sortKey) {
    case 'rating':
      return { averageRating: -1, ratingsCount: -1, upvotesCount: -1, createdAt: -1 };
    case 'downloads':
      return { downloadsCount: -1, upvotesCount: -1, createdAt: -1 };
    case 'recent':
      return { createdAt: -1 };
    case 'popular':
    case 'trending':
    default:
      return { upvotesCount: -1, downloadsCount: -1, createdAt: -1 };
  }
}

function computeTrendingScore(resource) {
  return (
    (resource.upvotesCount || 0) * 3 +
    (resource.averageRating || 0) * 5 +
    (resource.downloadsCount || 0) * 0.4 +
    (resource.commentsCount || 0) * 1.5
  );
}

async function recordActivity(userId, resourceId, action) {
  if (!userId || !resourceId) return;
  try {
    await ActivityLog.findOneAndUpdate(
      { user: userId, resource: resourceId, action },
      {
        $set: { lastAccessedAt: new Date() },
        $inc: { accessCount: 1 },
      },
      { upsert: true }
    );
  } catch (err) {
    console.error('Record activity error:', err);
  }
}

// Public list of subjects with counts
router.get('/subjects', async (_req, res) => {
  try {
    const counts = await Resource.aggregate([
      { $match: { status: 'approved' } },
      { $group: { _id: '$subject', count: { $sum: 1 } } },
      { $sort: { count: -1, _id: 1 } },
    ]);

    const countMap = new Map(counts.map((c) => [c._id, c.count]));
    const combined = new Set([...DEFAULT_SUBJECTS, ...counts.map((c) => c._id)]);

    const subjects = Array.from(combined).map((name) => ({
      name,
      count: countMap.get(name) || 0,
    }));

    return res.json({ subjects });
  } catch (err) {
    console.error('Subjects error:', err);
    return res.status(500).json({ error: 'Failed to load subject categories.' });
  }
});

// Filter metadata options (departments, semesters, units, subjects)
router.get('/filters', async (_req, res) => {
  try {
    const [deptAgg, semAgg] = await Promise.all([
      Resource.aggregate([
        { $match: { status: 'approved' } },
        { $group: { _id: '$department', count: { $sum: 1 } } },
      ]),
      Resource.aggregate([
        { $match: { status: 'approved' } },
        { $group: { _id: '$semester', count: { $sum: 1 } } },
      ]),
    ]);

    const deptMap = new Map(deptAgg.map((d) => [d._id, d.count]));
    const semMap = new Map(semAgg.map((s) => [s._id, s.count]));

    const departments = Array.from(new Set([...DEPARTMENTS, ...deptAgg.map((d) => d._id).filter(Boolean)])).map(
      (name) => ({ name, count: deptMap.get(name) || 0 })
    );
    const semesters = SEMESTERS.map((name) => ({ name, count: semMap.get(name) || 0 }));

    return res.json({ departments, semesters, units: UNITS });
  } catch (err) {
    console.error('Filters error:', err);
    return res.status(500).json({ error: 'Failed to load filter options.' });
  }
});

// Trending resources based on upvotes, ratings, and downloads
router.get('/trending', optionalAuth, async (req, res) => {
  try {
    const limitNum = Math.min(12, Math.max(1, parseInt(req.query.limit, 10) || 6));
    const docs = await Resource.find({ status: 'approved' })
      .populate('uploadedBy', 'name department semester role')
      .lean();

    const ranked = docs
      .map((doc) => ({ ...doc, trendingScore: computeTrendingScore(doc) }))
      .sort((a, b) => b.trendingScore - a.trendingScore)
      .slice(0, limitNum);

    const resources = await attachUserVoteStatus(ranked, req.user?._id);
    return res.json({ resources });
  } catch (err) {
    console.error('Trending resources error:', err);
    return res.status(500).json({ error: 'Failed to load trending resources.' });
  }
});

// AI-based resource recommendations using department, semester, preferred subjects & activity
router.get('/recommendations', optionalAuth, async (req, res) => {
  try {
    const targetDept = req.query.department || req.user?.department || '';
    const targetSem = req.query.semester || req.user?.semester || '';
    const preferredSubjects = new Set(req.user?.preferredSubjects || []);

    if (req.query.subject) {
      preferredSubjects.add(req.query.subject);
    }

    const interactedIds = new Set();
    if (req.user) {
      const [bookmarks, logs, votes] = await Promise.all([
        Bookmark.find({ user: req.user._id }).populate('resource', 'subject').lean(),
        ActivityLog.find({ user: req.user._id }).populate('resource', 'subject').lean(),
        Vote.find({ user: req.user._id }).populate('resource', 'subject').lean(),
      ]);
      for (const b of bookmarks) {
        if (b.resource?._id) interactedIds.add(b.resource._id.toString());
        if (b.resource?.subject) preferredSubjects.add(b.resource.subject);
      }
      for (const l of logs) {
        if (l.resource?._id) interactedIds.add(l.resource._id.toString());
        if (l.resource?.subject) preferredSubjects.add(l.resource.subject);
      }
      for (const v of votes) {
        if (v.resource?.subject) preferredSubjects.add(v.resource.subject);
      }
    }

    const filter = { status: 'approved' };
    if (req.user) {
      filter.uploadedBy = { $ne: req.user._id };
    }

    const candidates = await Resource.find(filter)
      .populate('uploadedBy', 'name department semester role')
      .lean();

    const scored = candidates.map((item) => {
      let score = 0;
      const matchReasons = [];

      if (targetDept && item.department === targetDept) {
        score += 35;
        matchReasons.push(`Matches ${targetDept} department`);
      }
      if (targetSem && item.semester === targetSem) {
        score += 30;
        matchReasons.push(`Relevant to ${targetSem}`);
      }
      if (preferredSubjects.has(item.subject)) {
        score += 25;
        matchReasons.push(`Matches your interest in ${item.subject}`);
      }
      if (item.isImportantExamMaterial) {
        score += 8;
      }

      const qualityBoost = Math.min(
        25,
        (item.averageRating || 0) * 2.5 + (item.upvotesCount || 0) * 1.5 + (item.downloadsCount || 0) * 0.1
      );
      score += qualityBoost;

      if (matchReasons.length === 0) {
        matchReasons.push(`Highly rated in ${item.subject}`);
      }

      return {
        ...item,
        recommendationScore: Math.round(score * 10) / 10,
        matchReasons,
        alreadyInteracted: interactedIds.has(item._id.toString()),
      };
    });

    scored.sort((a, b) => {
      if (a.alreadyInteracted !== b.alreadyInteracted) {
        return a.alreadyInteracted ? 1 : -1;
      }
      return b.recommendationScore - a.recommendationScore;
    });

    const top = scored.slice(0, 6);
    const resources = await attachUserVoteStatus(top, req.user?._id);
    return res.json({
      resources,
      context: {
        department: targetDept || 'All',
        semester: targetSem || 'All',
        subjects: Array.from(preferredSubjects),
      },
    });
  } catch (err) {
    console.error('Recommendations error:', err);
    return res.status(500).json({ error: 'Failed to generate recommendations.' });
  }
});

// Contribution leaderboard & achievement badges
router.get('/leaderboard', async (_req, res) => {
  try {
    const agg = await Resource.aggregate([
      { $match: { status: 'approved' } },
      {
        $group: {
          _id: '$uploadedBy',
          approvedUploads: { $sum: 1 },
          totalUpvotes: { $sum: '$upvotesCount' },
          totalDownloads: { $sum: '$downloadsCount' },
          avgRatingSum: { $sum: { $cond: [{ $gt: ['$ratingsCount', 0] }, '$averageRating', 0] } },
          ratedCount: { $sum: { $cond: [{ $gt: ['$ratingsCount', 0] }, 1, 0] } },
          pyqCount: { $sum: { $cond: [{ $eq: ['$resourceType', 'pyq'] }, 1, 0] } },
        },
      },
      {
        $lookup: {
          from: 'users',
          localField: '_id',
          foreignField: '_id',
          as: 'userDoc',
        },
      },
      { $unwind: '$userDoc' },
      { $match: { 'userDoc.isSuspended': { $ne: true } } },
    ]);

    const contributors = agg
      .map((row) => {
        const averageRating = row.ratedCount > 0 ? Math.round((row.avgRatingSum / row.ratedCount) * 10) / 10 : 0;
        const score = Math.round(
          row.approvedUploads * 15 +
            row.totalUpvotes * 3 +
            row.totalDownloads * 0.5 +
            averageRating * 4
        );
        const badges = computeBadges({
          approvedUploads: row.approvedUploads,
          totalUpvotes: row.totalUpvotes,
          totalDownloads: row.totalDownloads,
          pyqCount: row.pyqCount,
        });

        return {
          user: {
            _id: row.userDoc._id,
            name: row.userDoc.name,
            department: row.userDoc.department,
            semester: row.userDoc.semester,
            role: row.userDoc.role,
          },
          approvedUploads: row.approvedUploads,
          totalUpvotes: row.totalUpvotes,
          totalDownloads: row.totalDownloads,
          pyqCount: row.pyqCount,
          averageRating,
          score,
          badges,
        };
      })
      .sort((a, b) => b.score - a.score || b.approvedUploads - a.approvedUploads);

    return res.json({ contributors });
  } catch (err) {
    console.error('Leaderboard error:', err);
    return res.status(500).json({ error: 'Failed to load contributor leaderboard.' });
  }
});

// Logged-in student's bookmarked resources
router.get('/bookmarks', authenticate, async (req, res) => {
  try {
    const bookmarks = await Bookmark.find({ user: req.user._id })
      .sort({ createdAt: -1 })
      .populate({
        path: 'resource',
        populate: { path: 'uploadedBy', select: 'name department semester role' },
      });

    const validDocs = bookmarks
      .map((b) => b.resource)
      .filter((r) => r && r.status === 'approved');

    const resources = await attachUserVoteStatus(validDocs, req.user._id);
    return res.json({ resources });
  } catch (err) {
    console.error('Fetch bookmarks error:', err);
    return res.status(500).json({ error: 'Failed to load bookmarked resources.' });
  }
});

// Logged-in student's download history
router.get('/history/downloads', authenticate, async (req, res) => {
  try {
    const logs = await ActivityLog.find({ user: req.user._id, action: 'download' })
      .sort({ lastAccessedAt: -1 })
      .limit(40)
      .populate({
        path: 'resource',
        populate: { path: 'uploadedBy', select: 'name department semester role' },
      });

    const validPairs = logs.filter((l) => l.resource && l.resource.status === 'approved');
    const enriched = await attachUserVoteStatus(
      validPairs.map((l) => l.resource),
      req.user._id
    );

    const history = enriched.map((resObj, idx) => ({
      ...resObj,
      lastAccessedAt: validPairs[idx].lastAccessedAt,
      accessCount: validPairs[idx].accessCount,
    }));

    return res.json({ resources: history });
  } catch (err) {
    console.error('Download history error:', err);
    return res.status(500).json({ error: 'Failed to load download history.' });
  }
});

// Logged-in student's recently viewed resources
router.get('/history/recent', authenticate, async (req, res) => {
  try {
    const logs = await ActivityLog.find({ user: req.user._id, action: 'view' })
      .sort({ lastAccessedAt: -1 })
      .limit(20)
      .populate({
        path: 'resource',
        populate: { path: 'uploadedBy', select: 'name department semester role' },
      });

    const validPairs = logs.filter((l) => l.resource && l.resource.status === 'approved');
    const enriched = await attachUserVoteStatus(
      validPairs.map((l) => l.resource),
      req.user._id
    );

    const history = enriched.map((resObj, idx) => ({
      ...resObj,
      lastAccessedAt: validPairs[idx].lastAccessedAt,
      accessCount: validPairs[idx].accessCount,
    }));

    return res.json({ resources: history });
  } catch (err) {
    console.error('Recent views error:', err);
    return res.status(500).json({ error: 'Failed to load recently viewed resources.' });
  }
});

// Logged-in student's own uploaded resources and summary stats
router.get('/mine', authenticate, async (req, res) => {
  try {
    const resources = await Resource.find({ uploadedBy: req.user._id })
      .populate('uploadedBy', 'name department semester role')
      .sort({ createdAt: -1 });

    const enriched = await attachUserVoteStatus(resources, req.user._id);
    const stats = enriched.reduce(
      (acc, item) => {
        if (item.status === 'approved') {
          acc.activeUploads += 1;
        }
        if (item.status === 'pending') {
          acc.pendingUploads += 1;
        }
        acc.totalUploads += 1;
        acc.totalUpvotes += item.upvotesCount || 0;
        acc.totalDownloads += item.downloadsCount || 0;
        return acc;
      },
      { totalUploads: 0, activeUploads: 0, pendingUploads: 0, totalUpvotes: 0, totalDownloads: 0 }
    );

    return res.json({ resources: enriched, stats });
  } catch (err) {
    console.error('Fetch my resources error:', err);
    return res.status(500).json({ error: 'Failed to load your uploaded resources.' });
  }
});

// Browse & search approved resources
router.get('/', optionalAuth, async (req, res) => {
  try {
    const {
      q = '',
      subject = 'All',
      department = 'All',
      semester = 'All',
      unit = 'All',
      examPrep = '',
      examYear = '',
      examType = '',
      type = 'all',
      sort = 'popular',
      page = '1',
      limit = '24',
    } = req.query;

    const filter = { status: 'approved' };

    if (subject && subject !== 'All') {
      filter.subject = subject;
    }
    if (department && department !== 'All') {
      filter.department = department;
    }
    if (semester && semester !== 'All') {
      filter.semester = semester;
    }
    if (unit && unit !== 'All') {
      filter.unit = unit;
    }
    if (examPrep === 'true') {
      filter.$and = filter.$and || [];
      filter.$and.push({
        $or: [
          { isImportantExamMaterial: true },
          { resourceType: 'pyq' },
          { unit: { $ne: '' } },
        ],
      });
    }
    if (examYear && examYear !== 'All') {
      filter.examYear = examYear;
    }
    if (examType && examType !== 'All') {
      filter.examType = examType;
    }
    if (type && type !== 'all' && RESOURCE_TYPES.includes(type)) {
      filter.resourceType = type;
    }

    const trimmedQuery = q.trim();
    if (trimmedQuery) {
      const regex = new RegExp(escapeRegex(trimmedQuery), 'i');
      filter.$and = filter.$and || [];
      filter.$and.push({
        $or: [
          { title: regex },
          { description: regex },
          { subject: regex },
          { department: regex },
          { unit: regex },
          { originalFileName: regex },
        ],
      });
    }

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(50, Math.max(1, parseInt(limit, 10) || 24));
    const skip = (pageNum - 1) * limitNum;

    let docs;
    let total;

    if (sort === 'trending') {
      const allMatched = await Resource.find(filter)
        .populate('uploadedBy', 'name department semester role')
        .lean();
      total = allMatched.length;
      allMatched.sort((a, b) => computeTrendingScore(b) - computeTrendingScore(a));
      docs = allMatched.slice(skip, skip + limitNum);
    } else {
      [docs, total] = await Promise.all([
        Resource.find(filter)
          .populate('uploadedBy', 'name department semester role')
          .sort(getSortOrder(sort))
          .skip(skip)
          .limit(limitNum),
        Resource.countDocuments(filter),
      ]);
    }

    const resources = await attachUserVoteStatus(docs, req.user?._id);

    return res.json({
      resources,
      total,
      page: pageNum,
      totalPages: Math.max(1, Math.ceil(total / limitNum)),
    });
  } catch (err) {
    console.error('List resources error:', err);
    return res.status(500).json({ error: 'Failed to load study resources.' });
  }
});

// Single resource detail (also logs 'view' for Recently Viewed)
router.get('/:id', optionalAuth, async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ error: 'Invalid resource ID.' });
    }

    const doc = await Resource.findById(id).populate('uploadedBy', 'name department semester role');
    if (!doc) {
      return res.status(404).json({ error: 'Resource not found.' });
    }

    const isOwner = req.user && doc.uploadedBy && doc.uploadedBy._id.toString() === req.user._id.toString();
    const isAdmin = req.user?.role === 'admin';
    if (doc.status !== 'approved' && !isOwner && !isAdmin) {
      return res.status(404).json({ error: 'Resource is not available.' });
    }

    if (req.user && doc.status === 'approved') {
      await recordActivity(req.user._id, doc._id, 'view');
    }

    const [resource] = await attachUserVoteStatus([doc], req.user?._id);
    return res.json({ resource });
  } catch (err) {
    console.error('Get resource error:', err);
    return res.status(500).json({ error: 'Failed to load resource.' });
  }
});

// Inline file preview (PDF, images, text) without downloading
router.get('/:id/preview', optionalAuth, async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ error: 'Invalid resource ID.' });
    }

    const resource = await Resource.findById(id);
    if (!resource) {
      return res.status(404).json({ error: 'Resource not found.' });
    }

    const isOwner = req.user && resource.uploadedBy.toString() === req.user._id.toString();
    if (resource.status !== 'approved' && !isOwner && req.user?.role !== 'admin') {
      return res.status(404).json({ error: 'Resource is not available for preview.' });
    }

    const filename = path.basename(resource.filePath || '');
    const fullPath = path.join(UPLOAD_DIR, filename);
    if (!filename || !fs.existsSync(fullPath)) {
      return res.status(404).json({ error: 'File preview is not available.' });
    }

    if (req.user && resource.status === 'approved') {
      await recordActivity(req.user._id, resource._id, 'view');
    }

    res.setHeader('Content-Type', resource.mimeType || 'application/octet-stream');
    res.setHeader(
      'Content-Disposition',
      `inline; filename="${encodeURIComponent(resource.originalFileName || filename)}"`
    );
    // Allow framing from the React frontend
    res.removeHeader('X-Frame-Options');
    return res.sendFile(fullPath);
  } catch (err) {
    console.error('Preview error:', err);
    return res.status(500).json({ error: 'Failed to preview resource.' });
  }
});

// Upload a new study resource (with duplicate detection + admin approval workflow)
router.post('/', authenticate, upload.single('file'), async (req, res) => {
  const cleanupFile = () => {
    if (req.file) {
      removeStoredFile(req.file.filename);
    }
  };

  try {
    const {
      title,
      description,
      subject,
      department,
      semester,
      unit,
      isImportantExamMaterial,
      examYear,
      examType,
      resourceType,
      externalUrl,
    } = req.body;

    if (!title || !title.trim() || !description || !description.trim() || !subject || !subject.trim()) {
      cleanupFile();
      return res.status(400).json({ error: 'Title, description, and subject category are required.' });
    }

    if (!RESOURCE_TYPES.includes(resourceType)) {
      cleanupFile();
      return res.status(400).json({ error: 'Invalid resource type selected.' });
    }

    if (resourceType === 'link') {
      if (!isValidHttpUrl(externalUrl)) {
        cleanupFile();
        return res.status(400).json({ error: 'Please provide a valid http:// or https:// educational URL.' });
      }
    } else if (!req.file) {
      return res.status(400).json({ error: 'Please attach a study material file to upload.' });
    }

    const trimmedTitle = title.trim();
    const trimmedSubject = subject.trim();
    const normalizedUrl = externalUrl && isValidHttpUrl(externalUrl) ? externalUrl.trim() : '';

    let fileHash = '';
    if (req.file) {
      fileHash = await computeFileHash(req.file.path);
    }

    // Duplicate resource detection (file SHA-256 hash, identical URL, or identical title+subject)
    const duplicateOrClauses = [
      {
        title: new RegExp(`^${escapeRegex(trimmedTitle)}$`, 'i'),
        subject: new RegExp(`^${escapeRegex(trimmedSubject)}$`, 'i'),
      },
    ];
    if (fileHash) {
      duplicateOrClauses.push({ fileHash });
    }
    if (normalizedUrl) {
      duplicateOrClauses.push({ externalUrl: normalizedUrl });
    }

    const duplicate = await Resource.findOne({
      status: { $in: ['pending', 'approved'] },
      $or: duplicateOrClauses,
    }).select('_id title subject status');

    if (duplicate) {
      cleanupFile();
      return res.status(409).json({
        error: `Duplicate resource detected: "${duplicate.title}" (${duplicate.subject}) already exists on the platform.`,
        duplicateOf: duplicate,
      });
    }

    const requireApproval = await getRequireAdminApproval();
    const initialStatus = requireApproval && req.user.role === 'student' ? 'pending' : 'approved';

    const resource = await Resource.create({
      title: trimmedTitle,
      description: description.trim(),
      subject: trimmedSubject,
      department: department?.trim() || req.user.department || 'CSE',
      semester: semester?.trim() || req.user.semester || 'Semester 1',
      unit: unit?.trim() || '',
      isImportantExamMaterial:
        isImportantExamMaterial === true ||
        isImportantExamMaterial === 'true' ||
        resourceType === 'pyq',
      examYear: examYear?.trim() || '',
      examType: examType?.trim() || '',
      resourceType,
      filePath: req.file ? `uploads/${req.file.filename}` : '',
      originalFileName: req.file ? req.file.originalname : '',
      mimeType: req.file ? req.file.mimetype : '',
      fileSize: req.file ? req.file.size : 0,
      fileHash,
      externalUrl: normalizedUrl,
      uploadedBy: req.user._id,
      status: initialStatus,
    });

    if (initialStatus === 'approved') {
      await notifyMatchingStudents(resource, req.user._id);
    }

    await resource.populate('uploadedBy', 'name department semester role');
    const [enriched] = await attachUserVoteStatus([resource], req.user._id);

    return res.status(201).json({
      resource: enriched,
      requiresApproval: initialStatus === 'pending',
    });
  } catch (err) {
    cleanupFile();
    console.error('Upload resource error:', err);
    return res.status(500).json({ error: 'Failed to upload study resource.' });
  }
});

// Update own resource metadata
router.put('/:id', authenticate, async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ error: 'Invalid resource ID.' });
    }

    const resource = await Resource.findById(id);
    if (!resource) {
      return res.status(404).json({ error: 'Resource not found.' });
    }

    const isOwner = resource.uploadedBy.toString() === req.user._id.toString();
    if (!isOwner && req.user.role !== 'admin') {
      return res.status(403).json({ error: 'You can only edit your own uploaded resources.' });
    }

    const {
      title,
      description,
      subject,
      department,
      semester,
      unit,
      isImportantExamMaterial,
      examYear,
      examType,
      externalUrl,
    } = req.body;

    if (title !== undefined) {
      if (!title.trim()) return res.status(400).json({ error: 'Title cannot be empty.' });
      resource.title = title.trim();
    }
    if (description !== undefined) {
      if (!description.trim()) return res.status(400).json({ error: 'Description cannot be empty.' });
      resource.description = description.trim();
    }
    if (subject !== undefined) {
      if (!subject.trim()) return res.status(400).json({ error: 'Subject cannot be empty.' });
      resource.subject = subject.trim();
    }
    if (department !== undefined && department.trim()) {
      resource.department = department.trim();
    }
    if (semester !== undefined && semester.trim()) {
      resource.semester = semester.trim();
    }
    if (unit !== undefined) {
      resource.unit = unit.trim();
    }
    if (isImportantExamMaterial !== undefined) {
      resource.isImportantExamMaterial = Boolean(isImportantExamMaterial);
    }
    if (examYear !== undefined) {
      resource.examYear = String(examYear).trim();
    }
    if (examType !== undefined) {
      resource.examType = String(examType).trim();
    }
    if (externalUrl !== undefined && resource.resourceType === 'link') {
      if (!isValidHttpUrl(externalUrl)) {
        return res.status(400).json({ error: 'Please provide a valid http:// or https:// URL.' });
      }
      resource.externalUrl = externalUrl.trim();
    }

    await resource.save();
    await resource.populate('uploadedBy', 'name department semester role');
    const [enriched] = await attachUserVoteStatus([resource], req.user._id);
    return res.json({ resource: enriched });
  } catch (err) {
    console.error('Update resource error:', err);
    return res.status(500).json({ error: 'Failed to update resource.' });
  }
});

// Delete own resource (or admin delete)
router.delete('/:id', authenticate, async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ error: 'Invalid resource ID.' });
    }

    const resource = await Resource.findById(id);
    if (!resource) {
      return res.status(404).json({ error: 'Resource not found.' });
    }

    const isOwner = resource.uploadedBy.toString() === req.user._id.toString();
    if (!isOwner && req.user.role !== 'admin') {
      return res.status(403).json({ error: 'You do not have permission to delete this resource.' });
    }

    removeStoredFile(resource.filePath);
    await Promise.all([
      Vote.deleteMany({ resource: resource._id }),
      Bookmark.deleteMany({ resource: resource._id }),
      Review.deleteMany({ resource: resource._id }),
      Comment.deleteMany({ resource: resource._id }),
      ActivityLog.deleteMany({ resource: resource._id }),
    ]);
    await resource.deleteOne();

    return res.json({ message: 'Resource deleted successfully.' });
  } catch (err) {
    console.error('Delete resource error:', err);
    return res.status(500).json({ error: 'Failed to delete resource.' });
  }
});

// Toggle upvote on a resource
router.post('/:id/upvote', authenticate, async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ error: 'Invalid resource ID.' });
    }

    const resource = await Resource.findById(id);
    if (!resource || resource.status !== 'approved') {
      return res.status(404).json({ error: 'Resource not found.' });
    }

    const existingVote = await Vote.findOne({ user: req.user._id, resource: resource._id });
    let upvoted = false;

    if (existingVote) {
      await existingVote.deleteOne();
      resource.upvotesCount = Math.max(0, (resource.upvotesCount || 0) - 1);
      upvoted = false;
    } else {
      await Vote.create({ user: req.user._id, resource: resource._id });
      resource.upvotesCount = (resource.upvotesCount || 0) + 1;
      upvoted = true;
    }

    await resource.save();
    return res.json({ upvoted, upvotesCount: resource.upvotesCount });
  } catch (err) {
    if (err.code === 11000) {
      const resource = await Resource.findById(req.params.id);
      return res.json({ upvoted: true, upvotesCount: resource?.upvotesCount || 0 });
    }
    console.error('Upvote error:', err);
    return res.status(500).json({ error: 'Failed to update vote.' });
  }
});

// Toggle bookmark on a resource
router.post('/:id/bookmark', authenticate, async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ error: 'Invalid resource ID.' });
    }

    const resource = await Resource.findById(id);
    if (!resource || resource.status !== 'approved') {
      return res.status(404).json({ error: 'Resource not found.' });
    }

    const existing = await Bookmark.findOne({ user: req.user._id, resource: resource._id });
    let bookmarked = false;

    if (existing) {
      await existing.deleteOne();
      bookmarked = false;
    } else {
      await Bookmark.create({ user: req.user._id, resource: resource._id });
      bookmarked = true;
    }

    return res.json({ bookmarked });
  } catch (err) {
    if (err.code === 11000) {
      return res.json({ bookmarked: true });
    }
    console.error('Bookmark error:', err);
    return res.status(500).json({ error: 'Failed to update bookmark.' });
  }
});

// Get & post/update ratings and reviews
router.get('/:id/reviews', async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ error: 'Invalid resource ID.' });
    }

    const reviews = await Review.find({ resource: id })
      .populate('user', 'name department semester')
      .sort({ updatedAt: -1 });

    return res.json({ reviews });
  } catch (err) {
    console.error('List reviews error:', err);
    return res.status(500).json({ error: 'Failed to load reviews.' });
  }
});

router.post('/:id/reviews', authenticate, async (req, res) => {
  try {
    const { id } = req.params;
    const { rating, comment = '' } = req.body;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ error: 'Invalid resource ID.' });
    }

    const numericRating = Number(rating);
    if (!Number.isInteger(numericRating) || numericRating < 1 || numericRating > 5) {
      return res.status(400).json({ error: 'Rating must be an integer between 1 and 5.' });
    }

    const resource = await Resource.findById(id);
    if (!resource || resource.status !== 'approved') {
      return res.status(404).json({ error: 'Resource not found.' });
    }

    const review = await Review.findOneAndUpdate(
      { user: req.user._id, resource: resource._id },
      { rating: numericRating, comment: String(comment).trim().slice(0, 1000) },
      { upsert: true, new: true, runValidators: true }
    ).populate('user', 'name department semester');

    const stats = await Review.aggregate([
      { $match: { resource: resource._id } },
      { $group: { _id: null, avg: { $avg: '$rating' }, count: { $sum: 1 } } },
    ]);

    resource.averageRating = stats[0] ? Math.round(stats[0].avg * 10) / 10 : 0;
    resource.ratingsCount = stats[0] ? stats[0].count : 0;
    await resource.save();

    return res.status(201).json({
      review,
      averageRating: resource.averageRating,
      ratingsCount: resource.ratingsCount,
    });
  } catch (err) {
    console.error('Create review error:', err);
    return res.status(500).json({ error: 'Failed to submit rating and review.' });
  }
});

// Comments & replies
router.get('/:id/comments', async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ error: 'Invalid resource ID.' });
    }

    const comments = await Comment.find({ resource: id })
      .populate('user', 'name department semester role')
      .sort({ createdAt: 1 });

    return res.json({ comments });
  } catch (err) {
    console.error('List comments error:', err);
    return res.status(500).json({ error: 'Failed to load comments.' });
  }
});

router.post('/:id/comments', authenticate, async (req, res) => {
  try {
    const { id } = req.params;
    const { content, parentComment = null } = req.body;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ error: 'Invalid resource ID.' });
    }
    if (!content || !content.trim()) {
      return res.status(400).json({ error: 'Comment text cannot be empty.' });
    }

    const resource = await Resource.findById(id);
    if (!resource || resource.status !== 'approved') {
      return res.status(404).json({ error: 'Resource not found.' });
    }

    let parentDoc = null;
    if (parentComment) {
      if (!mongoose.Types.ObjectId.isValid(parentComment)) {
        return res.status(400).json({ error: 'Invalid parent comment ID.' });
      }
      parentDoc = await Comment.findOne({ _id: parentComment, resource: resource._id });
      if (!parentDoc) {
        return res.status(404).json({ error: 'Parent comment not found.' });
      }
    }

    const comment = await Comment.create({
      user: req.user._id,
      resource: resource._id,
      parentComment: parentDoc ? parentDoc._id : null,
      content: content.trim().slice(0, 1200),
    });

    await comment.populate('user', 'name department semester role');

    resource.commentsCount = await Comment.countDocuments({ resource: resource._id });
    await resource.save();

    if (parentDoc) {
      await createNotification({
        recipient: parentDoc.user,
        actor: req.user._id,
        type: 'reply',
        title: 'New reply to your comment',
        message: `${req.user.name} replied on "${resource.title}".`,
        resource: resource._id,
      });
    } else {
      await createNotification({
        recipient: resource.uploadedBy,
        actor: req.user._id,
        type: 'comment',
        title: 'New comment on your resource',
        message: `${req.user.name} commented on "${resource.title}".`,
        resource: resource._id,
      });
    }

    return res.status(201).json({ comment, commentsCount: resource.commentsCount });
  } catch (err) {
    console.error('Post comment error:', err);
    return res.status(500).json({ error: 'Failed to post comment.' });
  }
});

router.delete('/:id/comments/:commentId', authenticate, async (req, res) => {
  try {
    const { id, commentId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id) || !mongoose.Types.ObjectId.isValid(commentId)) {
      return res.status(400).json({ error: 'Invalid ID.' });
    }

    const comment = await Comment.findOne({ _id: commentId, resource: id });
    if (!comment) {
      return res.status(404).json({ error: 'Comment not found.' });
    }

    const isOwner = comment.user.toString() === req.user._id.toString();
    if (!isOwner && req.user.role !== 'admin') {
      return res.status(403).json({ error: 'You can only delete your own comments.' });
    }

    await Comment.deleteMany({
      $or: [{ _id: comment._id }, { parentComment: comment._id }],
    });

    const commentsCount = await Comment.countDocuments({ resource: id });
    await Resource.findByIdAndUpdate(id, { commentsCount });

    return res.json({ message: 'Comment deleted.', commentsCount });
  } catch (err) {
    console.error('Delete comment error:', err);
    return res.status(500).json({ error: 'Failed to delete comment.' });
  }
});

// Download uploaded file (also records Download History for logged-in user)
router.get('/:id/download', optionalAuth, async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ error: 'Invalid resource ID.' });
    }

    const resource = await Resource.findById(id);
    if (!resource) {
      return res.status(404).json({ error: 'Resource not found.' });
    }

    const isOwner = req.user && resource.uploadedBy.toString() === req.user._id.toString();
    if (resource.status !== 'approved' && !isOwner && req.user?.role !== 'admin') {
      return res.status(404).json({ error: 'Resource is no longer available.' });
    }

    if (resource.resourceType === 'link' && !resource.filePath) {
      resource.downloadsCount = (resource.downloadsCount || 0) + 1;
      await resource.save();
      if (req.user) {
        await recordActivity(req.user._id, resource._id, 'download');
      }
      return res.json({ externalUrl: resource.externalUrl, downloadsCount: resource.downloadsCount });
    }

    const filename = path.basename(resource.filePath || '');
    const fullPath = path.join(UPLOAD_DIR, filename);
    if (!filename || !fs.existsSync(fullPath)) {
      return res.status(404).json({ error: 'Uploaded file is missing from server storage.' });
    }

    resource.downloadsCount = (resource.downloadsCount || 0) + 1;
    await resource.save();
    if (req.user) {
      await recordActivity(req.user._id, resource._id, 'download');
    }

    return res.download(fullPath, resource.originalFileName || filename);
  } catch (err) {
    console.error('Download error:', err);
    return res.status(500).json({ error: 'Failed to download resource.' });
  }
});

// Track visit for external educational links (also logs Download/Visit History if logged in)
router.post('/:id/visit', optionalAuth, async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ error: 'Invalid resource ID.' });
    }

    const resource = await Resource.findByIdAndUpdate(
      id,
      { $inc: { downloadsCount: 1 } },
      { new: true }
    );
    if (!resource) {
      return res.status(404).json({ error: 'Resource not found.' });
    }
    if (req.user) {
      await recordActivity(req.user._id, resource._id, 'download');
    }
    return res.json({ downloadsCount: resource.downloadsCount });
  } catch (err) {
    console.error('Track visit error:', err);
    return res.status(500).json({ error: 'Failed to track visit.' });
  }
});

// Report / flag inappropriate content
router.post('/:id/flag', authenticate, async (req, res) => {
  try {
    const { id } = req.params;
    const { reason } = req.body;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ error: 'Invalid resource ID.' });
    }
    if (!reason || !reason.trim()) {
      return res.status(400).json({ error: 'Please provide a reason for reporting this resource.' });
    }

    const resource = await Resource.findById(id);
    if (!resource || resource.status === 'removed') {
      return res.status(404).json({ error: 'Resource not found.' });
    }

    resource.isFlagged = true;
    resource.flagReason = reason.trim().slice(0, 400);
    resource.flaggedBy = req.user._id;
    await resource.save();

    return res.json({ message: 'Resource flagged for administrator review.' });
  } catch (err) {
    console.error('Flag resource error:', err);
    return res.status(500).json({ error: 'Failed to report resource.' });
  }
});

module.exports = router;
