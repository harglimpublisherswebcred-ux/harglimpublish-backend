const Book = require('../models/Book');
const Order = require('../models/Order');
const User = require('../models/User');
const PublishRequest = require('../models/PublishRequest');
const Shipment = require('../models/Shipment');

class AdminCoreRepository {
  getRevenueAggregation() {
    return Order.aggregate([
      { $match: { status: { $in: ['DELIVERED', 'SHIPPED', 'PROCESSING'] } } },
      { $group: { _id: null, totalRevenue: { $sum: '$totalPrice' } } }
    ]);
  }

  countOrders() {
    return Order.countDocuments();
  }

  getBooksSoldAggregation() {
    return Order.aggregate([
      { $match: { status: { $in: ['DELIVERED', 'SHIPPED', 'PROCESSING'] } } },
      { $unwind: '$items' },
      { $group: { _id: null, totalBooksSold: { $sum: '$items.quantity' } } }
    ]);
  }

  countBooks() {
    return Book.countDocuments();
  }

  listBooks(query = {}, { skip = 0, limit = 20, sort = { createdAt: -1 } } = {}) {
    return Book.find(query)
      .populate('author', 'name email role')
      .populate('category', 'name slug')
      .sort(sort)
      .skip(skip)
      .limit(limit)
      .lean();
  }

  countBooksByQuery(query = {}) {
    return Book.countDocuments(query);
  }

  countUsers() {
    return User.countDocuments();
  }

  listUsers(query = {}, { skip = 0, limit = 20 } = {}) {
    return User.find(query).select('-password').sort({ createdAt: -1, _id: -1 }).skip(skip).limit(limit);
  }

  findUsersForAdminSearch(regex, { limit = 50 } = {}) {
    return User.find({ $or: [{ name: regex }, { email: regex }] }).select('_id').limit(limit).lean();
  }

  countUsersByQuery(query = {}) {
    return User.countDocuments(query);
  }

  findUserById(id, { includeInvitation = false } = {}) {
    const query = User.findById(id);
    return includeInvitation ? query.select('+authorInvitation') : query;
  }

  findUserForInvitation(id) {
    return User.findById(id).select('+password +authorInvitation');
  }

  findUserByEmail(email) {
    return User.findExactEmail(email, '+authorInvitation');
  }

  createUser(data) {
    const user = new User(data);
    return user.save();
  }

  deleteUserById(id) {
    return User.findByIdAndDelete(id);
  }

  updateUser(id, data) {
    return User.findByIdAndUpdate(id, data, { returnDocument: 'after', runValidators: true }).select('-password');
  }

  createBook(data) {
    const book = new Book(data);
    return book.save();
  }

  findBookBySlug(slug) {
    return Book.findOne({ slug });
  }

  findBookById(id) {
    return Book.findById(id)
      .populate('author', 'name email role')
      .populate('category', 'name slug')
      .lean();
  }

  updateBook(id, data, session) {
    return Book.findByIdAndUpdate(id, data, { returnDocument: 'after', runValidators: true, session });
  }

  deleteBook(id) {
    return Book.findByIdAndDelete(id);
  }

  listOrders(query = {}, { skip = 0, limit = 20, sort = { createdAt: -1 } } = {}) {
    return Order.find(query)
      .populate('user', 'name email')
      .populate('items.book', 'title slug coverImage mrp price isbn status format')
      .sort(sort)
      .skip(skip)
      .limit(limit)
      .lean();
  }

  countOrdersByQuery(query = {}) {
    return Order.countDocuments(query);
  }

  findShipmentsByOrderIds(orderIds = []) {
    return Shipment.find({ order: { $in: orderIds } })
      .select('_id order status courier trackingNumber trackingUrl')
      .sort({ createdAt: -1 })
      .lean();
  }

  findOrderById(id) {
    return Order.findById(id);
  }

  transitionPaidOrder(id, previousStatus, status) {
    return Order.findOneAndUpdate({ _id: id, status: previousStatus, isPaid: true }, {
      $set: { status }, $push: { trackingUpdates: { status, description: `Order status updated to ${status}` } }
    }, { returnDocument: 'after', runValidators: true });
  }

  listPublishRequests(query = {}, { skip = 0, limit = 20, sort = { createdAt: -1 } } = {}) {
    return PublishRequest.find(query)
      .populate('user', 'name email')
      .populate('book', 'title status coverImage mrp')
      .populate('packageId', 'name')
      .sort(sort)
      .skip(skip)
      .limit(limit)
      .lean();
  }

  countPublishRequestsByQuery(query = {}) {
    return PublishRequest.countDocuments(query);
  }

  findPublishRequestById(id, session) {
    return PublishRequest.findById(id)
      .session(session || null)
      .populate('user', 'name email')
      .populate('book')
      .populate('packageId', 'name');
  }

  updatePublishRequestStatus(id, status) {
    return PublishRequest.findByIdAndUpdate(id, { status }, { returnDocument: 'after' }).populate('user');
  }

  updatePublishRequestDetails(id, data, session) {
    return PublishRequest.findByIdAndUpdate(id, { $set: data }, { returnDocument: 'after', session })
      .populate('user', 'name email')
      .populate('book')
      .populate('packageId', 'name');
  }
}

module.exports = new AdminCoreRepository();
module.exports.AdminCoreRepository = AdminCoreRepository;


