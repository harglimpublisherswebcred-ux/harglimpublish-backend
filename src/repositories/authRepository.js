const User = require('../models/User');
const AuthSession = require('../models/AuthSession');
const AuthIdentity = require('../models/AuthIdentity');

class AuthRepository {
  findUserByEmail(email, options = {}) {
    return User.findExactEmail(email, options.includePassword ? '+password +authVersion' : '-password');
  }

  createUser(userData) {
    return User.create(userData);
  }

  createAuthIdentity(identityData) {
    return AuthIdentity.create(identityData);
  }

  findAuthIdentity(provider, providerSubject, options = {}) {
    const query = AuthIdentity.findOne({ provider, providerSubject });
    if (options.populateUser) query.populate({ path: 'user', select: '+authVersion' });
    return query;
  }

  findAuthIdentityByUserAndProvider(userId, provider) {
    return AuthIdentity.findOne({ user: userId, provider });
  }

  updateAuthIdentity(identityId, updates) {
    return AuthIdentity.findByIdAndUpdate(identityId, updates, { returnDocument: 'after' });
  }

  findUserById(id, { forAuth = false } = {}) {
    const query = User.findById(id);
    return forAuth ? query.select('+authVersion') : query;
  }

  setResetToken(id, tokenHash, expiresAt) {
    const now = new Date();
    return User.updateOne({ _id: id, isActive: { $ne: false }, $or: [
      { passwordResetRequestedAt: { $exists: false } }, { passwordResetRequestedAt: { $lte: new Date(+now - 60000) } }
    ] }, { passwordResetToken: tokenHash, passwordResetExpires: expiresAt, passwordResetRequestedAt: now,
      passwordResetPurpose: 'recovery' });
  }

  clearResetToken(id, tokenHash) {
    return User.updateOne({ _id: id, passwordResetToken: tokenHash }, {
      $unset: { passwordResetToken: 1, passwordResetExpires: 1, passwordResetPurpose: 1 }
    });
  }

  replacePassword(filter, passwordHash) {
    return User.findOneAndUpdate(filter, {
      $set: { password: passwordHash },
      $unset: { passwordResetToken: 1, passwordResetExpires: 1, passwordResetPurpose: 1 },
      $inc: { authVersion: 1 }
    }, { returnDocument: 'after' }).select('+authVersion');
  }

  saveUser(user) {
    return user.save();
  }

  createSession(data) {
    return AuthSession.create(data);
  }

  findSessionByRefreshTokenHash(refreshTokenHash) {
    return AuthSession.findOne({ refreshTokenHash }).select('+refreshTokenHash');
  }

  consumeRefreshSession(sessionId, now = new Date()) {
    return AuthSession.findOneAndUpdate({ _id: sessionId, revokedAt: { $exists: false }, expiresAt: { $gt: now } },
      { revokedAt: now }, { returnDocument: 'after' });
  }

  revokeSession(sessionId, revokedAt = new Date()) {
    return AuthSession.findByIdAndUpdate(sessionId, { revokedAt }, { returnDocument: 'after' });
  }

  markSessionReplaced(sessionId, replacementId, revokedAt = new Date()) {
    return AuthSession.findByIdAndUpdate(sessionId, { revokedAt, replacedBy: replacementId }, { returnDocument: 'after' });
  }

  revokeUserSessions(userId, revokedAt = new Date()) {
    return AuthSession.updateMany({ user: userId, revokedAt: { $exists: false } }, { revokedAt });
  }

  revokeOlderSessions(userId, authVersion) {
    return AuthSession.updateMany({ user: userId, revokedAt: { $exists: false },
      $or: [{ authVersion: { $lt: authVersion } }, { authVersion: { $exists: false } }] }, { revokedAt: new Date() });
  }
}

module.exports = new AuthRepository();
module.exports.AuthRepository = AuthRepository;
