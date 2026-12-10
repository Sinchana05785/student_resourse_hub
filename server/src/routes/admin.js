const express = require('express');
const mongoose = require('mongoose');
const User = require('../models/User');
const Resource = require('../models/Resource');
const Vote = require('../models/Vote');
const { authenticate, requireAdmin } = require('../middleware/auth');
const { removeStoredFile } = require('../middleware/upload');

const router = express.Router();

router.use(authenticate, requireAdmin);

// Overview metrics for Admin Panel
router.get('/stats', async (_req, res) => {
  try {
    const [
      totalUsers,
      suspendedUsers,
      totalResources,
      flaggedResources,
      removedResources,
      totalsAgg,
      bySubject,
    ] = await Promise.all([
      User.countDocuments({}),
      User.countDocuments({ isSuspended: true }),
      Resource.countDocuments({ status: 'approved' }),
      Resource.countDocuments({ isFlagged: true, status: 'approved' }),
      Resource.countDocuments({ status: 'removed' }),
      Resource.aggregate([
        {
          $group: {
            _id: null,
            totalDownloads: { $sum: '$downloadsCount' },
            totalUpvotes: { $sum: '$upvotesCount' },
          },
        },
      ]),
      Resource.aggregate([
        { $match: { status: 'approved' } },
        { $group: { _id: '$subject', count: { $sum: 1 } } },
        { $sort: { count: -1 } },
        { $limit: 6 },
      ]),
    ]);

    const totals = totalsAgg[0] || { totalDownloads: 0, totalUpvotes: 0 };

    return res.json({
      stats: {
        totalUsers,
        activeUsers: totalUsers - suspendedUsers,
        suspendedUsers,
        totalResources,
        flaggedResources,
        removedResources,
        totalDownloads: totals.totalDownloads,
        totalUpvotes: totals.totalUpvotes,
        bySubject,
      },
    });
  } catch (err) {
    console.error('Admin stats error:', err);
    return res.status(500).json({ error: 'Failed to load admin statistics.' });
  }
});

// List users with resource upload counts
router.get('/users', async (req, res) => {
  try {
    const { q = '' } = req.query;
    const filter = {};
    if (q.trim()) {
      const safe = q.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const regex = new RegExp(safe, 'i');
      filter.$or = [{ name: regex }, { email: regex }, { department: regex }];
    }

    const [users, uploadCounts] = await Promise.all([
      User.find(filter).sort({ createdAt: -1 }),
      Resource.aggregate([{ $group: { _id: '$uploadedBy', count: { $sum: 1 } } }]),
    ]);

    const countMap = new Map(uploadCounts.map((c) => [c._id.toString(), c.count]));
    const enrichedUsers = users.map((u) => ({
      ...u.toJSON(),
      uploadsCount: countMap.get(u._id.toString()) || 0,
    }));

    return res.json({ users: enrichedUsers });
  } catch (err) {
    console.error('Admin list users error:', err);
    return res.status(500).json({ error: 'Failed to load users.' });
  }
});

// Suspend or reactivate a user
router.patch('/users/:id/suspend', async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ error: 'Invalid user ID.' });
    }
    if (id === req.user._id.toString()) {
      return res.status(400).json({ error: 'You cannot suspend your own administrator account.' });
    }

    const user = await User.findById(id);
    if (!user) {
      return res.status(404).json({ error: 'User not found.' });
    }

    user.isSuspended = typeof req.body.isSuspended === 'boolean' ? req.body.isSuspended : !user.isSuspended;
    await user.save();

    return res.json({ user: user.toJSON() });
  } catch (err) {
    console.error('Admin suspend user error:', err);
    return res.status(500).json({ error: 'Failed to update user status.' });
  }
});

// Delete a user and their resources/votes
router.delete('/users/:id', async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ error: 'Invalid user ID.' });
    }
    if (id === req.user._id.toString()) {
      return res.status(400).json({ error: 'You cannot delete your own administrator account.' });
    }

    const user = await User.findById(id);
    if (!user) {
      return res.status(404).json({ error: 'User not found.' });
    }

    const userResources = await Resource.find({ uploadedBy: user._id });
    for (const resItem of userResources) {
      removeStoredFile(resItem.filePath);
      await Vote.deleteMany({ resource: resItem._id });
    }
    await Resource.deleteMany({ uploadedBy: user._id });
    await Vote.deleteMany({ user: user._id });
    await user.deleteOne();

    return res.json({ message: 'User and their uploaded resources deleted.' });
  } catch (err) {
    console.error('Admin delete user error:', err);
    return res.status(500).json({ error: 'Failed to delete user.' });
  }
});

// List resources for moderation (flagged / removed / approved / all)
router.get('/resources', async (req, res) => {
  try {
    const { filter = 'all', q = '' } = req.query;
    const query = {};

    if (filter === 'flagged') {
      query.isFlagged = true;
      query.status = 'approved';
    } else if (filter === 'removed') {
      query.status = 'removed';
    } else if (filter === 'approved') {
      query.status = 'approved';
    }

    if (q.trim()) {
      const safe = q.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const regex = new RegExp(safe, 'i');
      query.$or = [{ title: regex }, { subject: regex }, { description: regex }];
    }

    const resources = await Resource.find(query)
      .populate('uploadedBy', 'name email department role')
      .populate('flaggedBy', 'name email')
      .sort({ isFlagged: -1, createdAt: -1 });

    return res.json({ resources });
  } catch (err) {
    console.error('Admin list resources error:', err);
    return res.status(500).json({ error: 'Failed to load moderation queue.' });
  }
});

// Moderate a resource: approve (clear flags) or remove (hide inappropriate content)
router.patch('/resources/:id/moderate', async (req, res) => {
  try {
    const { id } = req.params;
    const { action } = req.body;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ error: 'Invalid resource ID.' });
    }
    if (!['approve', 'remove'].includes(action)) {
      return res.status(400).json({ error: 'Action must be "approve" or "remove".' });
    }

    const resource = await Resource.findById(id);
    if (!resource) {
      return res.status(404).json({ error: 'Resource not found.' });
    }

    if (action === 'approve') {
      resource.status = 'approved';
      resource.isFlagged = false;
      resource.flagReason = '';
      resource.flaggedBy = null;
    } else {
      resource.status = 'removed';
      resource.isFlagged = false;
    }

    await resource.save();
    await resource.populate('uploadedBy', 'name email department role');
    return res.json({ resource });
  } catch (err) {
    console.error('Admin moderate error:', err);
    return res.status(500).json({ error: 'Failed to moderate resource.' });
  }
});

module.exports = router;
