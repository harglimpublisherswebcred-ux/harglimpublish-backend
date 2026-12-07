const jwt = require('jsonwebtoken');
const User = require('../models/User');
const logger = require('../utils/logger');
const { getJwtSecret } = require('../config/environment');
const { ACCESS_COOKIE, isCookieMode, readCookie } = require('./sessionCookies');

const attachUserFromToken = async (req) => {
  const token = isCookieMode(req)
    ? readCookie(req, ACCESS_COOKIE)
    : /^Bearer\s+(\S+)$/i.exec(req.headers.authorization || '')?.[1];
  if (!token) return null;
  const decoded = jwt.verify(token, getJwtSecret());
  const user = await User.findById(decoded.id).select('+authVersion');
  if (user?.isActive === false) {
    const error = new Error('User account is inactive');
    error.code = 'USER_INACTIVE';
    throw error;
  }
  if (user && (decoded.authVersion ?? 0) !== (user.authVersion ?? 0)) throw new Error('Access token revoked');
  return user;
};

const protect = async (req, res, next) => {
  res.set('Cache-Control', 'no-store');
  try {
    const user = await attachUserFromToken(req);
    if (!user) {
      return res.status(401).json({ status: 'error', message: 'Not authorized, no token' });
    }
    req.user = user;
    next();
  } catch (error) {
    if (error.code === 'USER_INACTIVE') return res.status(403).json({ success: false, error: error.code, message: error.message });
    logger.warn('auth.token_failed', { name: error.name });
    res.status(401).json({ status: 'error', message: 'Not authorized, token failed' });
  }
};

const optionalProtect = async (req, res, next) => {
  try {
    const user = await attachUserFromToken(req);
    if (user) req.user = user;
    next();
  } catch (error) {
    logger.warn('auth.optional_token_failed', { name: error.name });
    next();
  }
};

module.exports = { protect, optionalProtect };
