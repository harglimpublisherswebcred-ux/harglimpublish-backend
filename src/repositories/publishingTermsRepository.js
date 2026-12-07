const PublishingTermsAcceptance = require('../models/PublishingTermsAcceptance');
const PublishingTermsVersion = require('../models/PublishingTermsVersion');

class PublishingTermsRepository {
  async findVersionHash(version) {
    const published = await PublishingTermsVersion.findById(version).lean();
    if (published) return published.termsHash;
    // Preserve versions that already had acceptances before publication was recorded separately.
    const legacy = await PublishingTermsAcceptance.findOne({ version }).sort({ acceptedAt: 1, _id: 1 }).select('termsHash').lean();
    return legacy?.termsHash;
  }

  async pinVersion(version, termsHash) {
    const result = await PublishingTermsVersion.findOneAndUpdate({ _id: version }, {
      $setOnInsert: { termsHash, publishedAt: new Date() }
    }, { upsert: true, returnDocument: 'after' }).lean();
    return result.termsHash;
  }

  create(data, options = {}) {
    return PublishingTermsAcceptance.create([data], {
      ...(options.session ? { session: options.session } : {})
    }).then(([acceptance]) => acceptance);
  }

  findByUserAndVersion(userId, version, options = {}) {
    const query = PublishingTermsAcceptance.findOne({ user: userId, version });
    if (options.session) query.session(options.session);
    return options.lean === false ? query : query.lean();
  }

  findLatestByUser(userId) {
    return PublishingTermsAcceptance.findOne({ user: userId })
      .sort({ acceptedAt: -1 })
      .lean();
  }
}

module.exports = new PublishingTermsRepository();
module.exports.PublishingTermsRepository = PublishingTermsRepository;
