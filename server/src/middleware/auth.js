const jwt = require('jsonwebtoken');
const User = require('../models/User');

function getJwtSecret() {
  return process.env.JWT_SECRET || 'study_hub_dev_secret_change_in_production';
}

function signToken(user) {
  return jwt.sign(
    { sub: user._id.toString(), role: user.role },
    getJwtSecret(),
    { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
  );
}

async function resolveUserFromRequest(req) {
  let token = '';
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    token = authHeader.slice(7).trim();
  } else if (typeof req.query?.token === 'string' && req.query.token.trim()) {
    token = req.query.token.trim();
  }

  if (!token) return null;

  const decoded = jwt.verify(token, getJwtSecret());
  const user = await User.findById(decoded.sub);
  return user || null;
}

async function authenticate(req, res, next) {
  try {
    const user = await resolveUserFromRequest(req);
    if (!user) {
      return res.status(401).json({ error: 'Authentication required. Please log in.' });
    }
    if (user.accountStatus === 'pending') {
      return res.status(403).json({ error: 'Your account is pending Administrator approval.' });
    }
    if (user.accountStatus === 'rejected') {
      return res.status(403).json({ error: 'Your account request was declined by the Administrator.' });
    }
    if (user.isSuspended) {
      return res.status(403).json({ error: 'Your account has been suspended by an administrator.' });
    }
    req.user = user;
    next();
  } catch (err) {
    return res.status(401).json({ error: 'Invalid or expired session token.' });
  }
}

async function optionalAuth(req, _res, next) {
  try {
    const user = await resolveUserFromRequest(req);
    if (user && !user.isSuspended && user.accountStatus === 'approved') {
      req.user = user;
    } else {
      req.user = null;
    }
  } catch (_err) {
    req.user = null;
  }
  next();
}

function requireAdmin(req, res, next) {
  if (!req.user || req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Administrator privileges required.' });
  }
  next();
}

module.exports = {
  signToken,
  authenticate,
  optionalAuth,
  requireAdmin,
};
