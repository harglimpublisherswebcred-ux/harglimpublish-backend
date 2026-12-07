const crypto = require('crypto');
const User = require('../models/User');
const { getJwtSecret } = require('../config/environment');
const { getEmailConfig, getResetOrigin } = require('../config/email');
const { sendAuthorInviteEmail, getInviteDelivery } = require('../utils/emailService');

const MINUTE = 60 * 1000;
const INVITE_LIFETIME = 7 * 24 * 60 * MINUTE;
const MAX_SEND_ATTEMPTS = 5;
const MAX_DELIVERY_CHECKS = 24;
const tokenFor = id => crypto.createHmac('sha256', getJwtSecret()).update(`author-invite:${id}`).digest('hex');
const hash = value => crypto.createHash('sha256').update(value).digest('hex');
const eligibleAuthor = { role: 'author', isActive: { $ne: false }, password: { $in: [null, ''] } };

const prepareInvitation = (recipient, now = new Date()) => {
  const id = crypto.randomUUID();
  return {
    passwordResetToken: hash(tokenFor(id)),
    passwordResetExpires: new Date(+now + INVITE_LIFETIME),
    passwordResetRequestedAt: now,
    passwordResetPurpose: 'author-invite',
    authorInvitation: {
      id, recipient, status: 'queued', attempts: 0, requestedAt: now, availableAt: now
    }
  };
};

const resendInvitation = async (user, now = new Date()) => {
  const filter = {
    ...eligibleAuthor, _id: user._id, email: user.email,
    'authorInvitation.status': { $ne: 'queued' },
    $or: [
      { 'authorInvitation.requestedAt': { $exists: false } },
      { 'authorInvitation.requestedAt': { $lte: new Date(+now - MINUTE) } }
    ]
  };
  return User.findOneAndUpdate(filter, { $set: prepareInvitation(user.email, now) }, { returnDocument: 'after' })
    .select('+authorInvitation');
};

const invitationStatus = (user) => {
  const status = user.authorInvitation?.status || 'untracked';
  return {
    invited: true,
    emailSent: ['accepted', 'delivered'].includes(status),
    emailDeliveryStatus: status
  };
};

const processInvitations = async ({
  now = new Date(), limit = 10, send = sendAuthorInviteEmail, getDelivery = getInviteDelivery,
  config = getEmailConfig(), origin = getResetOrigin()
} = {}) => {
  if (!config.key || !config.from || !origin) return 0;
  const leaseUntil = new Date(+now + 2 * MINUTE);
  let processed = 0;
  while (processed < limit) {
    const user = await User.findOneAndUpdate(
      { 'authorInvitation.availableAt': { $lte: now } },
      { $set: { 'authorInvitation.availableAt': leaseUntil }, $inc: { 'authorInvitation.attempts': 1 } },
      { sort: { 'authorInvitation.availableAt': 1 }, returnDocument: 'after', timestamps: false }
    ).select('+authorInvitation +passwordResetToken +password +passwordResetExpires');
    if (!user) break;
    processed += 1;
    const job = user.authorInvitation;
    const claim = { _id: user._id, 'authorInvitation.id': job.id, 'authorInvitation.attempts': job.attempts };
    const updateJob = (fields, next) => User.updateOne(claim, {
      $set: Object.fromEntries(Object.entries(fields).map(([key, value]) => [`authorInvitation.${key}`, value])),
      ...(next ? {} : { $unset: { 'authorInvitation.availableAt': 1 } })
    }, { timestamps: false });

    if (job.status === 'queued') {
      const token = tokenFor(job.id);
      if (user.password || user.role !== 'author' || user.isActive === false || user.email !== job.recipient
        || user.passwordResetToken !== hash(token) || !(user.passwordResetExpires > now)) {
        await updateJob({ status: 'superseded' });
        continue;
      }
      if (job.attempts > MAX_SEND_ATTEMPTS || +now - +job.requestedAt >= 23 * 60 * MINUTE) {
        await updateJob({ status: 'unconfirmed' });
        continue;
      }
      const from = job.from || config.from;
      const resetOrigin = job.origin || origin;
      await updateJob({ from, origin: resetOrigin }, true);
      const response = await send({ id: job.id, recipient: job.recipient, from, origin: resetOrigin }, token);
      if (response.data?.id) {
        await updateJob({ status: 'accepted', providerId: response.data.id, attempts: 0,
          availableAt: new Date(+now + 5 * MINUTE) }, true);
      } else if (response.statusCode >= 400 && response.statusCode < 500
        && ![408, 409, 429].includes(response.statusCode)) {
        await updateJob({ status: 'failed' });
      } else if (job.attempts >= MAX_SEND_ATTEMPTS) {
        await updateJob({ status: 'unconfirmed' });
      } else {
        await updateJob({ availableAt: new Date(+now + 2 ** job.attempts * MINUTE) }, true);
      }
      continue;
    }

    if (job.attempts > MAX_DELIVERY_CHECKS) {
      await updateJob({ status: 'unconfirmed' });
      continue;
    }
    const result = await getDelivery(job.providerId);
    const event = result.data?.last_event;
    if (['delivered', 'opened', 'clicked'].includes(event)) {
      await updateJob({ status: 'delivered', providerEvent: event });
    } else if (['failed', 'bounced', 'complained', 'suppressed', 'canceled'].includes(event)) {
      await updateJob({ status: 'failed', providerEvent: event });
    } else if (job.attempts >= MAX_DELIVERY_CHECKS) {
      await updateJob({ status: 'unconfirmed' });
    } else {
      await updateJob({ availableAt: new Date(+now + 15 * MINUTE) }, true);
    }
  }
  return processed;
};

module.exports = { prepareInvitation, resendInvitation, invitationStatus, processInvitations };
