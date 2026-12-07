const { URL } = require('url');

const getEmailConfig = () => {
  const production = process.env.NODE_ENV === 'production';
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const sender = process.env.FROM_EMAIL?.trim();
  const address = (/^[^<>]+<([^<>]+)>$/.exec(sender || '')?.[1] || sender || '').toLowerCase();
  return {
    key: /^re_[A-Za-z0-9_-]+$/.test(apiKey || '') ? apiKey : undefined,
    from: /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(address) && !/[\r\n]/.test(sender)
      && (!production || !address.endsWith('@resend.dev')) ? sender
      : !sender && !production ? 'onboarding@resend.dev' : undefined
  };
};

const getResetOrigin = () => {
  const production = process.env.NODE_ENV === 'production';
  const value = process.env.PASSWORD_RESET_FRONTEND_URL || process.env.FRONTEND_URL;
  try {
    const url = new URL(value || (production ? '' : 'http://localhost:3000'));
    if (!(production ? ['https:'] : ['http:', 'https:']).includes(url.protocol)
      || url.username || url.password || url.pathname !== '/' || url.search || url.hash) return undefined;
    return url.origin;
  } catch {
    return undefined;
  }
};

module.exports = { getEmailConfig, getResetOrigin };
