const ManualRoyaltyStatement = require('../models/ManualRoyaltyStatement');
const User = require('../models/User');
const Book = require('../models/Book');

class ManualRoyaltyRepository {
  findAuthorById(id) {
    return User.findOne({ _id: id, role: 'author' }).select('_id name email role').lean();
  }

  findBookById(id) {
    return Book.findById(id).select('_id title author').lean();
  }

  async create(data) {
    if (data.idempotencyKey || data.replacementFor) await ManualRoyaltyStatement.init();
    return ManualRoyaltyStatement.create(data);
  }

  findByIdempotencyKey(createdBy, idempotencyKey) {
    return ManualRoyaltyStatement.findOne({ createdBy, idempotencyKey }).select('+requestHash').lean();
  }

  findById(id) {
    return ManualRoyaltyStatement.findById(id)
      .populate('author', 'name email')
      .populate('createdBy', 'name email')
      .populate('voidedBy', 'name email')
      .lean();
  }

  async list(query, { skip, limit, forAuthor = false }) {
    const records = ManualRoyaltyStatement.find(query);
    if (forAuthor) {
      records.select('author periodStart periodEnd note items totalUnits totalRoyalty currency status createdAt')
        .populate('author', 'name');
    } else {
      records.populate('author', 'name email');
    }
    const [data, total] = await Promise.all([
      records.sort({ createdAt: -1, _id: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      ManualRoyaltyStatement.countDocuments(query),
    ]);
    return { data, total };
  }

  voidRecorded(id, data) {
    return ManualRoyaltyStatement.findOneAndUpdate(
      { _id: id, status: 'RECORDED' },
      { $set: { ...data, status: 'VOID' } },
      { returnDocument: 'after', runValidators: true }
    ).populate('author', 'name email');
  }
}

module.exports = new ManualRoyaltyRepository();
module.exports.ManualRoyaltyRepository = ManualRoyaltyRepository;
