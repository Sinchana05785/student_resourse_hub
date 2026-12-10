const path = require('path');
const fs = require('fs');
const express = require('express');
const mongoose = require('mongoose');
const Resource = require('../models/Resource');
const { RESOURCE_TYPES } = require('../models/Resource');
const Vote = require('../models/Vote');
const { authenticate, optionalAuth } = require('../middleware/auth');
const { upload, UPLOAD_DIR, removeStoredFile } = require('../middleware/upload');
const { DEFAULT_SUBJECTS, isValidHttpUrl, attachUserVoteStatus } = require('../utils/resourceHelpers');

const router = express.Router();

function escapeRegex(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function getSortOrder(sortKey) {
  switch (sortKey) {
    case 'popular':
      return { upvotesCount: -1, downloadsCount: -1, createdAt: -1 };
    case 'downloads':
      return { downloadsCount: -1, upvotesCount: -1, createdAt: -1 };
    case 'recent':
    default:
      return { createdAt: -1 };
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

// Logged-in student's own uploaded resources and summary stats
router.get('/mine', authenticate, async (req, res) => {
  try {
    const resources = await Resource.find({ uploadedBy: req.user._id })
      .populate('uploadedBy', 'name department semester role')
      .sort({ createdAt: -1 });

    const enriched = await attachUserVoteStatus(resources, req.user._id);
    const stats = enriched.reduce(
      (acc, item) => {
        if (item.status !== 'removed') {
          acc.activeUploads += 1;
        }
        acc.totalUploads += 1;
        acc.totalUpvotes += item.upvotesCount || 0;
        acc.totalDownloads += item.downloadsCount || 0;
        return acc;
      },
      { totalUploads: 0, activeUploads: 0, totalUpvotes: 0, totalDownloads: 0 }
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
      type = 'all',
      sort = 'popular',
      page = '1',
      limit = '24',
    } = req.query;

    const filter = { status: 'approved' };

    if (subject && subject !== 'All') {
      filter.subject = subject;
    }

    if (type && type !== 'all' && RESOURCE_TYPES.includes(type)) {
      filter.resourceType = type;
    }

    const trimmedQuery = q.trim();
    if (trimmedQuery) {
      const regex = new RegExp(escapeRegex(trimmedQuery), 'i');
      filter.$or = [
        { title: regex },
        { description: regex },
        { subject: regex },
        { originalFileName: regex },
      ];
    }

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(50, Math.max(1, parseInt(limit, 10) || 24));
    const skip = (pageNum - 1) * limitNum;

    const [docs, total] = await Promise.all([
      Resource.find(filter)
        .populate('uploadedBy', 'name department semester role')
        .sort(getSortOrder(sort))
        .skip(skip)
        .limit(limitNum),
      Resource.countDocuments(filter),
    ]);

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

// Single resource detail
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
    if (doc.status === 'removed' && !isOwner && !isAdmin) {
      return res.status(404).json({ error: 'Resource is no longer available.' });
    }

    const [resource] = await attachUserVoteStatus([doc], req.user?._id);
    return res.json({ resource });
  } catch (err) {
    console.error('Get resource error:', err);
    return res.status(500).json({ error: 'Failed to load resource.' });
  }
});

// Upload a new study resource (file or link)
router.post('/', authenticate, upload.single('file'), async (req, res) => {
  try {
    const { title, description, subject, resourceType, externalUrl } = req.body;

    const cleanupFile = () => {
      if (req.file) {
        removeStoredFile(req.file.filename);
      }
    };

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

    const resource = await Resource.create({
      title: title.trim(),
      description: description.trim(),
      subject: subject.trim(),
      resourceType,
      filePath: req.file ? `uploads/${req.file.filename}` : '',
      originalFileName: req.file ? req.file.originalname : '',
      mimeType: req.file ? req.file.mimetype : '',
      fileSize: req.file ? req.file.size : 0,
      externalUrl: externalUrl && isValidHttpUrl(externalUrl) ? externalUrl.trim() : '',
      uploadedBy: req.user._id,
    });

    await resource.populate('uploadedBy', 'name department semester role');
    const [enriched] = await attachUserVoteStatus([resource], req.user._id);

    return res.status(201).json({ resource: enriched });
  } catch (err) {
    if (req.file) {
      removeStoredFile(req.file.filename);
    }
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

    const { title, description, subject, externalUrl } = req.body;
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
    await Vote.deleteMany({ resource: resource._id });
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
    if (!resource || resource.status === 'removed') {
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

// Download uploaded file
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
    if (resource.status === 'removed' && !isOwner && req.user?.role !== 'admin') {
      return res.status(404).json({ error: 'Resource is no longer available.' });
    }

    if (resource.resourceType === 'link' && !resource.filePath) {
      resource.downloadsCount = (resource.downloadsCount || 0) + 1;
      await resource.save();
      return res.json({ externalUrl: resource.externalUrl, downloadsCount: resource.downloadsCount });
    }

    const filename = path.basename(resource.filePath || '');
    const fullPath = path.join(UPLOAD_DIR, filename);
    if (!filename || !fs.existsSync(fullPath)) {
      return res.status(404).json({ error: 'Uploaded file is missing from server storage.' });
    }

    resource.downloadsCount = (resource.downloadsCount || 0) + 1;
    await resource.save();

    return res.download(fullPath, resource.originalFileName || filename);
  } catch (err) {
    console.error('Download error:', err);
    return res.status(500).json({ error: 'Failed to download resource.' });
  }
});

// Track visit for external educational links
router.post('/:id/visit', async (req, res) => {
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
