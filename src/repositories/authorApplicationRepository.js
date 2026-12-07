const AuthorApplication = require('../models/AuthorApplication');
const User = require('../models/User');

class AuthorApplicationRepository {
  constructor({ applicationModel = AuthorApplication, userModel = User } = {}) {
    this.Application = applicationModel;
    this.User = userModel;
  }

  create(data) {
    return this.Application.create(data);
  }

  findByUser(userId) {
    return this.Application.findOne({ user: userId }).populate('user', 'name email role');
  }

  findById(id) {
    return this.Application.findById(id).populate('user', 'name email role');
  }

  updateById(id, update) {
    return this.Application.findByIdAndUpdate(id, update, {
      returnDocument: 'after',
      runValidators: true
    }).populate('user', 'name email role');
  }

  async list(filters = {}) {
    const page = Math.min(Math.max(parseInt(filters.page, 10) || 1, 1), 100000);
    const limit = Math.min(Math.max(parseInt(filters.limit, 10) || 25, 1), 100);
    const query = {};
    if (filters.status) query.status = filters.status;
    if (filters.search) query.$text = { $search: filters.search };
    const [data, total] = await Promise.all([
      this.Application.find(query)
        .select('user penName fullName email phone bio portfolioUrl experience status reviewedBy reviewedAt createdAt updatedAt')
        .populate('user', 'name email')
        .sort({ createdAt: -1, _id: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      this.Application.countDocuments(query)
    ]);
    return { data, pagination: { page, limit, total, pages: Math.ceil(total / limit) } };
  }

  updateUserRole(userId, role) {
    return this.User.findByIdAndUpdate(userId, { role }, {
      returnDocument: 'after',
      runValidators: true
    }).select('-password');
  }
}

module.exports = new AuthorApplicationRepository();
module.exports.AuthorApplicationRepository = AuthorApplicationRepository;
