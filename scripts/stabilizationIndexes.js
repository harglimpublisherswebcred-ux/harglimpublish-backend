require('dotenv').config();
const mongoose = require('mongoose');
const User = require('../src/models/User');
const AuthorApplication = require('../src/models/AuthorApplication');

const apply = process.argv.includes('--apply');
const targets = [
  [User, (key, options) => options.name === 'unique_email_case_insensitive' || key['authorInvitation.availableAt'] === 1],
  [AuthorApplication, (key) => key.fullName === 'text' || key.createdAt === -1]
];

async function run() {
  await mongoose.connect(process.env.MONGODB_URI, { autoIndex: false, autoCreate: false });
  const emailIndex = User.schema.indexes().find(([, options]) => options.name === 'unique_email_case_insensitive');
  const [[duplicates], emailWhitespaceRecords] = await Promise.all([
    User.collection.aggregate([
      { $group: { _id: { $trim: { input: { $convert: { input: '$email', to: 'string', onError: '', onNull: '' } } } }, count: { $sum: 1 } } },
      { $match: { count: { $gt: 1 } } },
      { $count: 'total' }
    ], { collation: emailIndex[1].collation, allowDiskUse: true }).toArray(),
    User.collection.countDocuments({ email: /^\s|\s$/ })
  ]);
  const report = {
    mode: apply ? 'apply' : 'dry-run',
    duplicateEmailGroups: duplicates?.total || 0,
    emailWhitespaceRecords,
    collections: []
  };
  const identityConflict = report.duplicateEmailGroups || report.emailWhitespaceRecords;
  for (const [model, select] of targets) {
    const { toCreate } = await model.diffIndexes();
    const planned = model.schema.indexes().filter(([key, options]) =>
      select(key, options) && options.name !== emailIndex[1].name
      && toCreate.some(missing => JSON.stringify(missing) === JSON.stringify(key))
    );
    if (model === User) {
      const indexes = await model.collection.indexes().catch(error => {
        if (error.code === 26) return [];
        throw error;
      });
      const exists = indexes.some(index => index.unique && !index.sparse && !index.partialFilterExpression
        && JSON.stringify(index.key) === JSON.stringify(emailIndex[0])
        && index.collation?.locale === 'en' && index.collation.strength === 2
        && !index.collation.caseLevel && !index.collation.numericOrdering && !index.collation.backwards
        && index.collation.alternate === 'non-ignorable' && !index.collation.normalization);
      if (!exists) planned.push(emailIndex);
    }
    report.collections.push({ collection: model.collection.name, missing: planned.map(([key, options]) => options.name || key) });
    if (apply && !identityConflict) {
      for (const [key, options] of planned) await model.collection.createIndex(key, options);
    }
  }
  console.log(JSON.stringify(report, null, 2));
  if (apply && identityConflict) process.exitCode = 1;
}

run().catch(error => {
  console.error('Index check failed', { name: error.name, code: error.code });
  process.exitCode = 1;
}).finally(() => mongoose.disconnect());
