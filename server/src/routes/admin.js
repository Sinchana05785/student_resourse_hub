const express = require('express');
const mongoose = require('mongoose');
const User = require('../models/User');
const Resource = require('../models/Resource');
const Vote = require('../models/Vote');
const Bookmark = require('../models/Bookmark');
const Review = require('../models/Review');
const Comment = require('../models/Comment');
const ActivityLog = require('../models/ActivityLog');
const SystemSetting = require('../models/SystemSetting');
const { authenticate, requireAdmin } = require('../middleware/auth');
const { removeStoredFile } = require('../middleware/upload');
const {
  createNotification,
  notifyMatchingStudents,
  getRequireAdminApproval,
} = require('../utils/resourceHelpers');

const router = express.Router();

router.use(authenticate, requireAdmin);

// Overview metrics & analytics for Admin Panel
router.get('/stats', async (_req, res) => {
  try {
    const [
      totalUsers,
      suspendedUsers,
      pendingFaculty,
      totalResources,
      pendingResources,
      rejectedResources,
      flaggedResources,
      removedResources,
      totalsAgg,
      bySubject,
      byDepartment,
      byType,
      topContributorsAgg,
      requireAdminApproval,
    ] = await Promise.all([
      User.countDocuments({}),
      User.countDocuments({ isSuspended: true }),
      User.countDocuments({ role: 'faculty', accountStatus: 'pending' }),
      Resource.countDocuments({ status: 'approved' }),
      Resource.countDocuments({ status: 'pending' }),
      Resource.countDocuments({ status: 'rejected' }),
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
        { $group: { _id: '$subject', count: { $sum: 1 }, downloads: { $sum: '$downloadsCount' } } },
        { $sort: { count: -1 } },
        { $limit: 8 },
      ]),
      Resource.aggregate([
        { $match: { status: 'approved' } },
        { $group: { _id: '$department', count: { $sum: 1 }, downloads: { $sum: '$downloadsCount' } } },
        { $sort: { count: -1 } },
      ]),
      Resource.aggregate([
        { $match: { status: 'approved' } },
        { $group: { _id: '$resourceType', count: { $sum: 1 } } },
        { $sort: { count: -1 } },
      ]),
      Resource.aggregate([
        { $match: { status: 'approved' } },
        {
          $group: {
            _id: '$uploadedBy',
            uploads: { $sum: 1 },
            upvotes: { $sum: '$upvotesCount' },
            downloads: { $sum: '$downloadsCount' },
          },
        },
        { $sort: { uploads: -1, upvotes: -1 } },
        { $limit: 5 },
        {
          $lookup: {
            from: 'users',
            localField: '_id',
            foreignField: '_id',
            as: 'user',
          },
        },
        { $unwind: '$user' },
      ]),
      getRequireAdminApproval(),
    ]);

    const totals = totalsAgg[0] || { totalDownloads: 0, totalUpvotes: 0 };

    return res.json({
      stats: {
        totalUsers,
        activeUsers: totalUsers - suspendedUsers,
        suspendedUsers,
        pendingFaculty,
        totalResources,
        pendingResources,
        rejectedResources,
        flaggedResources,
        removedResources,
        totalDownloads: totals.totalDownloads,
        totalUpvotes: totals.totalUpvotes,
        bySubject,
        byDepartment,
        byType,
        topContributors: topContributorsAgg.map((c) => ({
          _id: c._id,
          name: c.user.name,
          department: c.user.department,
          uploads: c.uploads,
          upvotes: c.upvotes,
          downloads: c.downloads,
        })),
        requireAdminApproval,
      },
    });
  } catch (err) {
    console.error('Admin stats error:', err);
    return res.status(500).json({ error: 'Failed to load admin statistics.' });
  }
});

router.get('/settings', async (_req, res) => {
  try {
    const requireAdminApproval = await getRequireAdminApproval();
    return res.json({ requireAdminApproval });
  } catch (err) {
    console.error('Get admin settings error:', err);
    return res.status(500).json({ error: 'Failed to load settings.' });
  }
});

router.patch('/settings', async (req, res) => {
  try {
    const { requireAdminApproval } = req.body;
    if (typeof requireAdminApproval !== 'boolean') {
      return res.status(400).json({ error: 'requireAdminApproval must be a boolean.' });
    }
    await SystemSetting.findOneAndUpdate(
      { key: 'requireAdminApproval' },
      { value: requireAdminApproval },
      { upsert: true, new: true }
    );
    return res.json({ requireAdminApproval });
  } catch (err) {
    console.error('Update admin settings error:', err);
    return res.status(500).json({ error: 'Failed to update settings.' });
  }
});

// List users with resource upload counts (supports role & accountStatus filters)
router.get('/users', async (req, res) => {
  try {
    const { q = '', role = '', accountStatus = '' } = req.query;
    const filter = {};
    if (role && ['student', 'faculty', 'admin'].includes(role)) {
      filter.role = role;
    }
    if (accountStatus && ['pending', 'approved', 'rejected'].includes(accountStatus)) {
      filter.accountStatus = accountStatus;
    }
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

// Approve or reject pending Faculty registration request (Admin only)
router.patch('/users/:id/approve-faculty', async (req, res) => {
  try {
    const { id } = req.params;
    const { action } = req.body;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ error: 'Invalid user ID.' });
    }
    if (!['approve', 'reject'].includes(action)) {
      return res.status(400).json({ error: 'Action must be "approve" or "reject".' });
    }

    const user = await User.findById(id);
    if (!user) {
      return res.status(404).json({ error: 'User not found.' });
    }
    if (user.role !== 'faculty') {
      return res.status(400).json({ error: 'Only faculty accounts require faculty approval.' });
    }

    user.accountStatus = action === 'approve' ? 'approved' : 'rejected';
    await user.save();

    return res.json({ user: user.toJSON() });
  } catch (err) {
    console.error('Approve faculty error:', err);
    return res.status(500).json({ error: 'Failed to update faculty approval status.' });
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
    if (user.role === 'admin') {
      return res.status(400).json({ error: 'The administrator account cannot be suspended.' });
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
    if (user.role === 'admin') {
      return res.status(400).json({ error: 'The administrator account cannot be deleted.' });
    }

    const userResources = await Resource.find({ uploadedBy: user._id });
    for (const resItem of userResources) {
      removeStoredFile(resItem.filePath);
      await Promise.all([
        Vote.deleteMany({ resource: resItem._id }),
        Bookmark.deleteMany({ resource: resItem._id }),
        Review.deleteMany({ resource: resItem._id }),
        Comment.deleteMany({ resource: resItem._id }),
        ActivityLog.deleteMany({ resource: resItem._id }),
      ]);
    }
    await Resource.deleteMany({ uploadedBy: user._id });
    await Promise.all([
      Vote.deleteMany({ user: user._id }),
      Bookmark.deleteMany({ user: user._id }),
      Review.deleteMany({ user: user._id }),
      Comment.deleteMany({ user: user._id }),
      ActivityLog.deleteMany({ user: user._id }),
    ]);
    await user.deleteOne();

    return res.json({ message: 'User and their uploaded resources deleted.' });
  } catch (err) {
    console.error('Admin delete user error:', err);
    return res.status(500).json({ error: 'Failed to delete user.' });
  }
});

// List resources for moderation (pending / flagged / approved / rejected / removed / all)
router.get('/resources', async (req, res) => {
  try {
    const { filter = 'all', q = '' } = req.query;
    const query = {};

    if (filter === 'pending') {
      query.status = 'pending';
    } else if (filter === 'flagged') {
      query.isFlagged = true;
      query.status = 'approved';
    } else if (filter === 'rejected') {
      query.status = 'rejected';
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
      .populate('uploadedBy', 'name email department semester role')
      .populate('flaggedBy', 'name email')
      .sort({ status: 1, isFlagged: -1, createdAt: -1 });

    return res.json({ resources });
  } catch (err) {
    console.error('Admin list resources error:', err);
    return res.status(500).json({ error: 'Failed to load moderation queue.' });
  }
});

// Moderate a resource: approve, reject, or remove
router.patch('/resources/:id/moderate', async (req, res) => {
  try {
    const { id } = req.params;
    const { action, rejectionReason = '' } = req.body;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ error: 'Invalid resource ID.' });
    }
    if (!['approve', 'reject', 'remove'].includes(action)) {
      return res.status(400).json({ error: 'Action must be "approve", "reject", or "remove".' });
    }

    const resource = await Resource.findById(id);
    if (!resource) {
      return res.status(404).json({ error: 'Resource not found.' });
    }

    const wasPending = resource.status === 'pending';

    if (action === 'approve') {
      resource.status = 'approved';
      resource.isFlagged = false;
      resource.flagReason = '';
      resource.flaggedBy = null;
      resource.rejectionReason = '';
      resource.reviewedBy = req.user._id;
      resource.reviewedAt = new Date();
    } else if (action === 'reject') {
      resource.status = 'rejected';
      resource.isFlagged = false;
      resource.rejectionReason = String(rejectionReason).trim().slice(0, 400);
      resource.reviewedBy = req.user._id;
      resource.reviewedAt = new Date();
    } else {
      resource.status = 'removed';
      resource.isFlagged = false;
      resource.reviewedBy = req.user._id;
      resource.reviewedAt = new Date();
    }

    await resource.save();

    if (action === 'approve' && wasPending) {
      await createNotification({
        recipient: resource.uploadedBy,
        actor: req.user._id,
        type: 'approval',
        title: 'Your resource was approved!',
        message: `"${resource.title}" has been approved and is now live for all students.`,
        resource: resource._id,
      });
      await notifyMatchingStudents(resource, resource.uploadedBy);
    } else if (action === 'reject') {
      await createNotification({
        recipient: resource.uploadedBy,
        actor: req.user._id,
        type: 'rejection',
        title: 'Resource upload needs changes',
        message: resource.rejectionReason
          ? `"${resource.title}" was not approved: ${resource.rejectionReason}`
          : `"${resource.title}" was rejected during admin review.`,
        resource: resource._id,
      });
    }

    await resource.populate('uploadedBy', 'name email department semester role');
    return res.json({ resource });
  } catch (err) {
    console.error('Admin moderate error:', err);
    return res.status(500).json({ error: 'Failed to moderate resource.' });
  }
});

module.exports = router;
