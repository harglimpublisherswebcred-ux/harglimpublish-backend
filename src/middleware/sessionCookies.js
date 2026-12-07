const jwt = require('jsonwebtoken');
const { configuredOrigins, parseBoolean } = require('../config/http');

const ACCESS_COOKIE = '__Host-harglim-access';
const REFRESH_COOKIE = '__Secure-harglim-refresh';
const isCookieMode = req => req.get('X-Auth-Mode') === 'cookie';
const cookieOptions = () => ({
  httpOnly: true,
  secure: true,
  sameSite: process.env.AUTH_COOKIE_SAME_SITE === 'none' ? 'none' : 'lax'
});

const validateCookieMode = (req, res, next) => {
  if (!isCookieMode(req)) return next();
  if (!parseBoolean(process.env.AUTH_COOKIE_MODE_ENABLED)) {
    return res.status(400).json({ success: false, error: 'COOKIE_AUTH_DISABLED' });
  }
  const origin = req.get('Origin');
  const unsafe = !['GET', 'HEAD', 'OPTIONS'].includes(req.method);
  if ((unsafe || origin) && !configuredOrigins().includes(origin)) {
    res.set('Cache-Control', 'no-store');
    return res.status(403).json({ success: false, error: 'COOKIE_AUTH_ORIGIN_DENIED' });
  }
  return next();
};

const readCookie = (req, name) => {
  const values = (req.get('Cookie') || '').split(';').map(value => value.trim())
    .filter(value => value.startsWith(`${name}=`));
  if (values.length !== 1) return undefined;
  const value = values[0].slice(name.length + 1);
  return /^[A-Za-z0-9_.-]+$/.test(value) ? value : undefined;
};

const sendSession = (req, res, data, status = 200) => {
  if (!isCookieMode(req)) return res.status(status).json({ success: true, data });
  const { token, refreshToken, refreshTokenExpiresAt, ...publicData } = data;
  res.cookie(ACCESS_COOKIE, token, { ...cookieOptions(), path: '/', expires: new Date(jwt.decode(token).exp * 1000) });
  res.cookie(REFRESH_COOKIE, refreshToken, {
    ...cookieOptions(), path: '/api/auth', expires: new Date(refreshTokenExpiresAt)
  });
  return res.status(status).json({ success: true, data: { ...publicData, refreshTokenExpiresAt } });
};

const clearSession = (res) => {
  res.clearCookie(ACCESS_COOKIE, { ...cookieOptions(), path: '/' });
  res.clearCookie(REFRESH_COOKIE, { ...cookieOptions(), path: '/api/auth' });
};

module.exports = { ACCESS_COOKIE, REFRESH_COOKIE, isCookieMode, validateCookieMode, readCookie, sendSession, clearSession };
