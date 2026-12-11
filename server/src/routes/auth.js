const express = require('express');
const bcrypt = require('bcryptjs');
const User = require('../models/User');
const Resource = require('../models/Resource');
const Bookmark = require('../models/Bookmark');
const ActivityLog = require('../models/ActivityLog');
const { authenticate, signToken } = require('../middleware/auth');
const { computeBadges } = require('../utils/resourceHelpers');

const router = express.Router();

router.post('/register', async (req, res) => {
  try {
    const { name, email, password, department, semester, role } = req.body;

    if (!name || !name.trim() || !email || !email.trim() || !password) {
      return res.status(400).json({ error: 'Name, email, and password are required.' });
    }
    if (password.length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters long.' });
    }
    if (role === 'admin') {
      return res.status(403).json({
        error: 'Administrator registration is disabled. Only one administrator is permitted.',
      });
    }
    if (role !== undefined && !['student', 'faculty'].includes(role)) {
      return res.status(400).json({ error: 'Role must be either "student" or "faculty".' });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const existing = await User.findOne({ email: normalizedEmail });
    if (existing) {
      return res.status(409).json({ error: 'An account with this email already exists.' });
    }

    const accountRole = role === 'faculty' ? 'faculty' : 'student';
    const accountStatus = accountRole === 'faculty' ? 'pending' : 'approved';
    const passwordHash = await bcrypt.hash(password, 10);
    const user = await User.create({
      name: name.trim(),
      email: normalizedEmail,
      passwordHash,
      role: accountRole,
      accountStatus,
      department: department?.trim() || 'CSE',
      semester: accountRole === 'faculty' ? 'Faculty' : semester?.trim() || 'Semester 1',
    });

    if (accountRole === 'faculty') {
      return res.status(201).json({
        pendingApproval: true,
        message: 'Faculty registration submitted! Please wait for Administrator approval before signing in.',
        user: user.toJSON(),
      });
    }

    const token = signToken(user);
    return res.status(201).json({ token, user: user.toJSON() });
  } catch (err) {
    console.error('Register error:', err);
    return res.status(500).json({ error: 'Failed to register user.' });
  }
});

router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required.' });
    }

    const user = await User.findOne({ email: email.trim().toLowerCase() });
    if (!user) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const matches = await bcrypt.compare(password, user.passwordHash);
    if (!matches) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    if (user.accountStatus === 'pending') {
      return res.status(403).json({
        error: 'Your faculty account is pending Administrator approval.',
      });
    }
    if (user.accountStatus === 'rejected') {
      return res.status(403).json({
        error: 'Your faculty account request was declined by the Administrator.',
      });
    }
    if (user.isSuspended) {
      return res.status(403).json({ error: 'Your account has been suspended by an administrator.' });
    }

    const token = signToken(user);
    return res.json({ token, user: user.toJSON() });
  } catch (err) {
    console.error('Login error:', err);
    return res.status(500).json({ error: 'Failed to log in.' });
  }
});

router.get('/me', authenticate, async (req, res) => {
  return res.json({ user: req.user.toJSON() });
});

router.put('/profile', authenticate, async (req, res) => {
  try {
    const { name, department, semester, bio, preferredSubjects } = req.body;

    if (name !== undefined) {
      if (!name.trim() || name.trim().length < 2) {
        return res.status(400).json({ error: 'Name must be at least 2 characters long.' });
      }
      req.user.name = name.trim();
    }
    if (department !== undefined && department.trim()) {
      req.user.department = department.trim();
    }
    if (semester !== undefined && semester.trim()) {
      req.user.semester = semester.trim();
    }
    if (bio !== undefined) {
      req.user.bio = String(bio).trim().slice(0, 400);
    }
    if (Array.isArray(preferredSubjects)) {
      req.user.preferredSubjects = preferredSubjects
        .map((s) => String(s).trim())
        .filter(Boolean)
        .slice(0, 10);
    }

    await req.user.save();
    return res.json({ user: req.user.toJSON() });
  } catch (err) {
    console.error('Update profile error:', err);
    return res.status(500).json({ error: 'Failed to update profile.' });
  }
});

router.get('/profile/summary', authenticate, async (req, res) => {
  try {
    const [resources, bookmarksCount, downloadsCount, viewsCount] = await Promise.all([
      Resource.find({ uploadedBy: req.user._id }).select(
        'status resourceType upvotesCount downloadsCount averageRating'
      ),
      Bookmark.countDocuments({ user: req.user._id }),
      ActivityLog.countDocuments({ user: req.user._id, action: 'download' }),
      ActivityLog.countDocuments({ user: req.user._id, action: 'view' }),
    ]);

    const metrics = resources.reduce(
      (acc, r) => {
        acc.totalUploads += 1;
        if (r.status === 'approved') {
          acc.approvedUploads += 1;
          if (r.resourceType === 'pyq') acc.pyqCount += 1;
        }
        if (r.status === 'pending') acc.pendingUploads += 1;
        acc.totalUpvotes += r.upvotesCount || 0;
        acc.totalDownloads += r.downloadsCount || 0;
        return acc;
      },
      {
        totalUploads: 0,
        approvedUploads: 0,
        pendingUploads: 0,
        totalUpvotes: 0,
        totalDownloads: 0,
        pyqCount: 0,
      }
    );

    const badges = computeBadges(metrics);

    return res.json({
      user: req.user.toJSON(),
      metrics: {
        ...metrics,
        bookmarksCount,
        downloadsHistoryCount: downloadsCount,
        recentViewsCount: viewsCount,
      },
      badges,
    });
  } catch (err) {
    console.error('Profile summary error:', err);
    return res.status(500).json({ error: 'Failed to load profile summary.' });
  }
});

module.exports = router;
