const mongoose = require('mongoose');

const publishingTermsVersionSchema = new mongoose.Schema({
  _id: { type: String, required: true },
  termsHash: { type: String, required: true, immutable: true },
  publishedAt: { type: Date, required: true, immutable: true },
}, { versionKey: false });

module.exports = mongoose.model('PublishingTermsVersion', publishingTermsVersionSchema);
