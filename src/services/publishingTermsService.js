const crypto = require('crypto');
const publishingTermsRepository = require('../repositories/publishingTermsRepository');
const contentRepository = require('../repositories/contentRepository');
const logger = require('../utils/logger');

class PublishingTermsError extends Error {
  constructor(message, code, statusCode = 400) {
    super(message);
    this.name = 'PublishingTermsError';
    this.code = code;
    this.statusCode = statusCode;
  }
}

const parseBoolean = (value, fallback = false) => {
  if (value === undefined || value === null || String(value).trim() === '') return fallback;
  return ['true', '1', 'yes', 'on'].includes(String(value).trim().toLowerCase());
};

const cleanVersion = () => String(process.env.PUBLISHING_TERMS_VERSION || '').trim() || null;

const sameVersionConflict = () => new PublishingTermsError(
  'Publishing terms content changed without a version change', 'PUBLISHING_TERMS_VERSION_CONFLICT', 409
);

class PublishingTermsService {
  constructor({ repository = publishingTermsRepository, contents = contentRepository, serviceLogger = logger } = {}) {
    this.repository = repository;
    this.contentRepository = contents;
    this.logger = serviceLogger;
  }

  isEnforcementEnabled() {
    return parseBoolean(process.env.PUBLISHING_TERMS_ENFORCEMENT_ENABLED, false);
  }

  getConfiguration() {
    const version = cleanVersion();
    return {
      version,
      effectiveAt: process.env.PUBLISHING_TERMS_EFFECTIVE_AT || null,
      enforcementEnabled: this.isEnforcementEnabled()
    };
  }

  async getPublicTerms() {
    const configuration = this.getConfiguration();
    const terms = configuration.version ? await this.readCurrentTerms() : null;
    if (configuration.enforcementEnabled) {
      this.requirePublishedTerms(configuration, terms);
      await this.assertVersionContent(configuration.version, terms.hash);
    }
    return {
      currentVersion: configuration.version,
      effectiveAt: configuration.effectiveAt,
      enforcementEnabled: configuration.enforcementEnabled,
      sections: terms?.sections || [],
      authorGuidelinesText: terms?.authorGuidelinesText || ''
    };
  }

  async getStatus(user) {
    const configuration = this.getConfiguration();
    const latest = await this.repository.findLatestByUser(user._id || user.id);
    const current = configuration.version
      ? await this.repository.findByUserAndVersion(user._id || user.id, configuration.version)
      : null;
    const terms = configuration.version ? await this.readCurrentTerms() : null;
    const versionHash = current ? await this.repository.findVersionHash(configuration.version) : null;
    const accepted = Boolean(current && terms?.sections.length && current.termsHash === terms.hash && versionHash === terms.hash);

    return {
      currentVersion: configuration.version,
      effectiveAt: configuration.effectiveAt,
      enforcementEnabled: configuration.enforcementEnabled,
      accepted,
      requiresAcceptance: configuration.enforcementEnabled && !accepted,
      acceptedVersion: current?.version || latest?.version || null,
      acceptedAt: current?.acceptedAt || latest?.acceptedAt || null
    };
  }

  async accept(user, payload = {}, context = {}, options = {}) {
    const configuration = this.getConfiguration();
    if (!configuration.version) {
      throw new PublishingTermsError(
        'Publishing terms version is not configured',
        'PUBLISHING_TERMS_NOT_CONFIGURED',
        503
      );
    }
    if (String(payload.version || '').trim() !== configuration.version) {
      throw new PublishingTermsError(
        'Publishing terms version is outdated. Refresh the terms and accept the current version.',
        'PUBLISHING_TERMS_VERSION_MISMATCH',
        409
      );
    }

    const userId = user._id || user.id;
    const terms = await this.readCurrentTerms();
    await this.assertVersionContent(configuration.version, terms.hash);
    const existing = await this.repository.findByUserAndVersion(userId, configuration.version, {
      session: options.session,
      lean: true
    });
    if (existing) {
      if (existing.termsHash !== terms.hash) throw sameVersionConflict();
      this.requirePublishedTerms(configuration, terms);
      return existing;
    }
    this.requirePublishedTerms(configuration, terms);
    if (await this.repository.pinVersion(configuration.version, terms.hash) !== terms.hash) throw sameVersionConflict();

    try {
      const acceptance = await this.repository.create({
        user: userId,
        version: configuration.version,
        termsHash: terms.hash,
        acceptedAt: new Date(),
        ipAddress: context.ipAddress ? String(context.ipAddress).slice(0, 100) : undefined,
        userAgent: context.userAgent ? String(context.userAgent).slice(0, 500) : undefined
      }, options);
      this.logger.info('publishing_terms.accepted', {
        userId: String(userId),
        version: configuration.version
      });
      return acceptance;
    } catch (error) {
      if (error?.code === 11000) {
        const saved = await this.repository.findByUserAndVersion(userId, configuration.version, {
          session: options.session,
          lean: true
        });
        if (!saved) throw error;
        if (saved.termsHash !== terms.hash) throw sameVersionConflict();
        return saved;
      }
      throw error;
    }
  }

  async assertAccepted(user, options = {}) {
    if (!this.isEnforcementEnabled() || user.role === 'admin') return null;
    const configuration = this.getConfiguration();
    const terms = await this.readCurrentTerms();
    this.requirePublishedTerms(configuration, terms);
    await this.assertVersionContent(configuration.version, terms.hash);
    const acceptance = await this.repository.findByUserAndVersion(user._id || user.id, configuration.version, {
      session: options.session,
      lean: true
    });
    if (acceptance && acceptance.termsHash !== terms.hash) throw sameVersionConflict();
    if (!acceptance) {
      throw new PublishingTermsError(
        'Accept the current publishing terms before submitting a manuscript',
        'PUBLISHING_TERMS_ACCEPTANCE_REQUIRED',
        403
      );
    }
    return acceptance;
  }

  async getSubmissionSnapshot(user) {
    const acceptance = await this.assertAccepted(user);
    return acceptance ? {
      termsAcceptance: acceptance._id,
      termsVersion: acceptance.version,
      termsAcceptedAt: acceptance.acceptedAt
    } : {};
  }

  async assertVersionContent(version, termsHash) {
    const publishedHash = await this.repository.findVersionHash(version);
    if (publishedHash && publishedHash !== termsHash) throw sameVersionConflict();
  }

  requirePublishedTerms(configuration, terms) {
    if (!configuration.version || (configuration.enforcementEnabled && !configuration.effectiveAt)) {
      throw new PublishingTermsError('Publishing terms version and effective date must be configured',
        'PUBLISHING_TERMS_NOT_CONFIGURED', 503);
    }
    if (!terms?.sections.length) {
      throw new PublishingTermsError('Publish the terms content before accepting or enforcing this version',
        'PUBLISHING_TERMS_NOT_PUBLISHED', 503);
    }
  }

  async readCurrentTerms() {
    const content = await this.contentRepository.findGlobal();
    const payload = {
      termsSectionsJson: content?.termsSectionsJson || '[]',
      nestedTermsSectionsJson: content?.siteSettings?.siteContent?.termsSectionsJson || null,
      authorGuidelinesText: content?.authorGuidelinesText || ''
    };
    let sections = [];
    try {
      const published = JSON.parse(payload.nestedTermsSectionsJson ?? payload.termsSectionsJson);
      if (Array.isArray(published)) sections = published.filter(section =>
        typeof section?.title === 'string' && section.title.trim()
        && typeof section.content === 'string' && section.content.trim());
    } catch {
      // Invalid CMS content is treated as unpublished.
    }
    return {
      hash: crypto.createHash('sha256').update(JSON.stringify(payload)).digest('hex'),
      sections: sections.map(({ title, content }) => ({ title, content })),
      authorGuidelinesText: payload.authorGuidelinesText
    };
  }
}

module.exports = new PublishingTermsService();
module.exports.PublishingTermsService = PublishingTermsService;
module.exports.PublishingTermsError = PublishingTermsError;
