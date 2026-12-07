require('dotenv').config();
const mongoose = require('mongoose');
const ManualRoyaltyStatement = require('../src/models/ManualRoyaltyStatement');
const logger = require('../src/utils/logger');

const APPLY = process.argv.includes('--apply');
const requiredIndexes = ManualRoyaltyStatement.schema.indexes().filter(([key, options]) =>
  (key.idempotencyKey === 1 && key.createdBy === 1) || options.name === 'unique_recorded_manual_royalty_replacement'
);

const run = async () => {
  await mongoose.connect(process.env.MONGODB_URI, { autoIndex: false, autoCreate: false });
  const indexes = await ManualRoyaltyStatement.collection.indexes().catch(error => {
    if (error.code === 26) return [];
    throw error;
  });
  const checks = requiredIndexes.map(([key, options]) => {
    const name = options.name || 'createdBy_1_idempotencyKey_1';
    const exists = indexes.some(index => index.name === name && index.unique
      && JSON.stringify(index.key) === JSON.stringify(key)
      && JSON.stringify(index.partialFilterExpression) === JSON.stringify(options.partialFilterExpression));
    return { name, key, options, exists };
  });
  const report = {
    mode: APPLY ? 'apply' : 'dry-run',
    indexes: checks.map(({ name, exists }) => ({ name, exists })),
    requiresMigration: checks.some(check => !check.exists),
    changed: false
  };

  if (APPLY) {
    for (const { key, options, name, exists } of checks) {
      if (exists) continue;
      await ManualRoyaltyStatement.collection.createIndex(key, { ...options, name });
      report.changed = true;
    }
  }

  console.log(JSON.stringify(report, null, 2));
  logger.info('manual_royalty_index.migration_completed', report);
  await mongoose.disconnect();
};

run().catch(async (error) => {
  logger.error('manual_royalty_index.migration_failed', { message: error.message, mode: APPLY ? 'apply' : 'dry-run' });
  try { await mongoose.disconnect(); } catch (_) { /* no-op */ }
  process.exit(1);
});
