const User = require('../models/User');
const Book = require('../models/Book');
const Order = require('../models/Order');

class AuthorRepository {
  findAuthors(filter, { skip, limit }) {
    return User.find(filter)
      .select('name profilePicture bio')
      .sort({ createdAt: -1, _id: -1 })
      .skip(skip)
      .limit(limit);
  }

  countAuthors(filter) {
    return User.countDocuments(filter);
  }

  countPublishedBooksByAuthors(authorIds) {
    return Book.aggregate([
      { $match: { author: { $in: authorIds }, status: 'published' } },
      { $group: { _id: '$author', total: { $sum: 1 } } }
    ]);
  }

  findAuthorById(id) {
    return User.findOne({ _id: id, role: 'author', isActive: { $ne: false } }).select('name profilePicture bio');
  }

  findPublishedBooksByAuthor(authorId, { sort, skip, limit }) {
    return Book.find({ author: authorId, status: 'published' })
      .select('-royaltyPercentage -reservedStock -printingCost -platformCharges -deliveryCharges')
      .populate('category', 'name slug')
      .sort(sort)
      .skip(skip)
      .limit(limit);
  }

  countPublishedBooksByAuthor(authorId) {
    return Book.countDocuments({ author: authorId, status: 'published' });
  }

  findBooksByAuthor(authorId) {
    return Book.find({ author: authorId });
  }

  findOrdersForBooks(bookIds) {
    return Order.find({ 'items.book': { $in: bookIds }, status: { $in: ['DELIVERED', 'SHIPPED', 'PROCESSING'] } });
  }

  findUserById(id) {
    return User.findById(id);
  }
}

module.exports = new AuthorRepository();
module.exports.AuthorRepository = AuthorRepository;
