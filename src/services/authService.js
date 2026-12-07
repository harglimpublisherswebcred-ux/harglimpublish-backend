const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const authRepository = require('../repositories/authRepository');
const googleIdentityProvider = require('./googleIdentityProvider');
const { sendWelcomeEmail, sendPasswordResetEmail } = require('../utils/emailService');
const { generateToken } = require('../utils/tokenUtils');
const logger = require('../utils/logger');

const REFRESH_TOKEN_BYTES = 48;
const DEFAULT_REFRESH_DAYS = 30;
const RESET_REPLY = 'If the account can receive a reset link, an email will be sent.';

const toAuthUser = (user) => ({
  _id: user.id || user._id,
  name: user.name,
  email: user.email,
  role: user.role
});

const serviceError = (message, statusCode, code) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  if (code) error.code = code;
  return error;
};

const hashToken = (token) => crypto.createHash('sha256').update(token).digest('hex');

const refreshExpiry = () => {
  const days = Math.max(parseInt(process.env.JWT_REFRESH_EXPIRE_DAYS, 10) || DEFAULT_REFRESH_DAYS, 1);
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000);
};

class AuthService {
  constructor(repository = authRepository, googleProvider = googleIdentityProvider, deliverReset = sendPasswordResetEmail) {
    this.repository = repository;
    this.googleProvider = googleProvider;
    this.deliverReset = deliverReset;
  }

  async issueTokens(user, context = {}) {
    const refreshToken = crypto.randomBytes(REFRESH_TOKEN_BYTES).toString('hex');
    const session = await this.repository.createSession({
      user: user._id,
      authVersion: user.authVersion ?? 0,
      refreshTokenHash: hashToken(refreshToken),
      userAgent: context.userAgent,
      ipAddress: context.ipAddress,
      expiresAt: refreshExpiry(),
      lastUsedAt: new Date()
    });

    return {
      user: toAuthUser(user),
      token: generateToken(user._id, user.authVersion ?? 0),
      refreshToken,
      refreshTokenExpiresAt: session.expiresAt
    };
  }

  async register({ name, email, password }, context = {}) {
    const existing = await this.repository.findUserByEmail(email);
    if (existing) throw serviceError('User already exists', 400);

    const user = await this.repository.createUser({
      name,
      email,
      password,
      role: 'reader'
    });

    if (!user) throw serviceError('Invalid user data', 400);

    sendWelcomeEmail(user);

    return this.issueTokens(user, context);
  }

  async login({ email, password }, context = {}) {
    const user = await this.repository.findUserByEmail(email, { includePassword: true });
    if (!user || !(await user.matchPassword(password))) {
      throw serviceError('Invalid credentials', 401);
    }

    if (user.isActive === false) throw serviceError('User account is inactive', 403);

    return this.issueTokens(user, context);
  }

  async loginWithGoogle({ credential }, context = {}) {
    const identity = await this.googleProvider.verifyCredential(credential);

    let authIdentity = await this.repository.findAuthIdentity(identity.provider, identity.providerSubject, { populateUser: true });
    if (authIdentity) {
      const user = authIdentity.user;
      if (!user) throw serviceError('Linked account was not found', 404, 'GOOGLE_IDENTITY_USER_NOT_FOUND');
      if (user.isActive === false) throw serviceError('User account is inactive', 403, 'USER_INACTIVE');

      await this.repository.updateAuthIdentity(authIdentity._id, {
        providerEmail: identity.email,
        emailVerified: identity.emailVerified,
        profilePicture: identity.picture,
        lastLoginAt: new Date()
      });

      logger.info('auth.google_login_success', {
        provider: identity.provider,
        userId: user._id,
        isNewUser: false
      });
      return this.issueTokens(user, context);
    }

    const existingEmailUser = await this.repository.findUserByEmail(identity.email);
    if (existingEmailUser) {
      throw serviceError(
        'An HM account already exists for this email. Sign in to the existing account before linking Google.',
        409,
        'ACCOUNT_LINK_REQUIRED'
      );
    }

    try {
      const user = await this.repository.createUser({
        name: identity.name,
        email: identity.email,
        profilePicture: identity.picture,
        role: 'reader'
      });

      await this.repository.createAuthIdentity({
        user: user._id,
        provider: identity.provider,
        providerSubject: identity.providerSubject,
        providerEmail: identity.email,
        emailVerified: identity.emailVerified,
        profilePicture: identity.picture,
        lastLoginAt: new Date()
      });

      sendWelcomeEmail(user);
      logger.info('auth.google_login_success', {
        provider: identity.provider,
        userId: user._id,
        isNewUser: true
      });
      return this.issueTokens(user, context);
    } catch (error) {
      if (error && error.code === 11000) {
        authIdentity = await this.repository.findAuthIdentity(identity.provider, identity.providerSubject, { populateUser: true });
        if (authIdentity && authIdentity.user) {
          if (authIdentity.user.isActive === false) throw serviceError('User account is inactive', 403, 'USER_INACTIVE');
          return this.issueTokens(authIdentity.user, context);
        }
        throw serviceError(
          'An HM account already exists for this email. Sign in to the existing account before linking Google.',
          409,
          'ACCOUNT_LINK_REQUIRED'
        );
      }
      throw error;
    }
  }

  async refresh({ userId, authVersion, refreshToken }, context = {}) {
    if (refreshToken) {
      if (typeof refreshToken !== 'string' || !/^[0-9a-f]{96}$/.test(refreshToken)) {
        throw serviceError('Invalid or expired refresh token', 401);
      }
      const session = await this.repository.findSessionByRefreshTokenHash(hashToken(refreshToken));
      if (!session || session.revokedAt || new Date(session.expiresAt) <= new Date()) {
        throw serviceError('Invalid or expired refresh token', 401);
      }

      const user = await this.repository.findUserById(session.user, { forAuth: true });
      if (!user || user.isActive === false || (session.authVersion ?? 0) !== (user.authVersion ?? 0)
        || !(await this.repository.consumeRefreshSession(session._id))) {
        throw serviceError('Invalid or expired refresh token', 401);
      }

      const rotated = await this.issueTokens(user, context);
      const replacement = await this.repository.findSessionByRefreshTokenHash(hashToken(rotated.refreshToken));
      await this.repository.markSessionReplaced(session._id, replacement && replacement._id);
      return rotated;
    }

    const user = userId && await this.repository.findUserById(userId, { forAuth: true });
    if (!user || user.isActive === false || (authVersion ?? 0) !== (user.authVersion ?? 0)) {
      throw serviceError('Invalid or expired refresh token', 401);
    }
    return this.issueTokens(user, context);
  }

  async logout({ userId, refreshToken, all = false } = {}) {
    if (all && userId) {
      await this.repository.revokeUserSessions(userId);
      return { message: 'Logged out from all sessions' };
    }

    if (typeof refreshToken === 'string' && /^[0-9a-f]{96}$/.test(refreshToken)) {
      const session = await this.repository.findSessionByRefreshTokenHash(hashToken(refreshToken));
      if (session) await this.repository.revokeSession(session._id);
    }

    return { message: 'Logged out successfully' };
  }

  async forgotPassword(email) {
    const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
    if (normalizedEmail.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) return { message: RESET_REPLY };
    const user = await this.repository.findUserByEmail(normalizedEmail).catch(error => {
      if (error.code !== 'AMBIGUOUS_EMAIL') throw error;
      logger.warn('auth.password_reset_ambiguous_identity');
      return null;
    });
    if (!user || user.isActive === false) return { message: RESET_REPLY };
    const resetToken = crypto.randomBytes(32).toString('hex');
    const tokenHash = hashToken(resetToken);
    const saved = await this.repository.setResetToken(user._id, tokenHash, new Date(Date.now() + 10 * 60 * 1000));
    if (!saved.matchedCount) return { message: RESET_REPLY };
    if (process.env.NODE_ENV === 'test') return { message: RESET_REPLY, resetToken };
    // Return the same response without waiting on the provider for known accounts.
    Promise.resolve().then(() => this.deliverReset(user.email, resetToken)).then(async (sent) => {
      if (!sent) {
        await this.repository.clearResetToken(user._id, tokenHash);
        logger.warn('auth.password_reset_delivery_failed');
      }
    }).catch(async () => {
      logger.warn('auth.password_reset_delivery_failed');
      await this.repository.clearResetToken(user._id, tokenHash).catch(() => logger.warn('auth.password_reset_cleanup_failed'));
    });
    return { message: RESET_REPLY };
  }

  async resetPassword(token, password, context = {}) {
    if (typeof token !== 'string' || !/^[a-f0-9]{64}$/.test(token)) throw serviceError('Invalid or expired reset token', 400);
    const user = await this.replacePassword({ passwordResetToken: hashToken(token), passwordResetExpires: { $gt: new Date() },
      isActive: { $ne: false },
      $or: [{ passwordResetPurpose: { $ne: 'author-invite' } }, { role: 'author', password: { $in: [null, ''] } }]
    }, password);
    if (!user) throw serviceError('Invalid or expired reset token', 400);
    return this.issueTokens(user, context);
  }

  async changePassword(userId, currentPassword, nextPassword, context = {}) {
    const user = await this.repository.findUserById(userId).select('+password');
    if (!user || typeof currentPassword !== 'string' || !(await user.matchPassword(currentPassword))) throw serviceError('Invalid current password', 401);
    const updated = await this.replacePassword({ _id: userId, password: user.password, isActive: { $ne: false } }, nextPassword);
    if (!updated) throw serviceError('Invalid current password', 401);
    return this.issueTokens(updated, context);
  }

  async replacePassword(filter, password) {
    if (typeof password !== 'string' || password.length < 6 || Buffer.byteLength(password) > 72) {
      throw serviceError('Password must be at least 6 characters and no more than 72 bytes', 400);
    }
    const user = await this.repository.replacePassword(filter, await bcrypt.hash(password, 10));
    if (user) await this.repository.revokeOlderSessions(user._id, user.authVersion);
    return user;
  }

  getCurrentUser(userId) {
    return this.repository.findUserById(userId);
  }
}

module.exports = new AuthService();
module.exports.AuthService = AuthService;
