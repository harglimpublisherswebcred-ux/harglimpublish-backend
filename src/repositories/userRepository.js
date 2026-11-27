const User = require('../models/User');
const Book = require('../models/Book');
const Order = require('../models/Order');
const Invoice = require('../models/Invoice');
const Notification = require('../models/Notification');
const Payment = require('../models/Payment');
const Shipment = require('../models/Shipment');

class UserRepository {
  findById(id) {
    return User.findById(id);
  }

  findByIdWithPayoutDetails(id) {
    return User.findById(id).select('+payoutDetails');
  }

  countOrders(userId) {
    return Order.countDocuments({ user: userId });
  }

  findOrders(query, { skip, limit }) {
    return Order.find(query)
      .populate('items.book', 'title coverImage price')
      .sort('-createdAt')
      .skip(skip)
      .limit(limit);
  }

  countOrdersByQuery(query) {
    return Order.countDocuments(query);
  }

  findInvoices(query, { skip, limit }) {
    return Invoice.find(query)
      .populate('order', 'orderNumber status totalPrice')
      .populate('payment', 'status amount paymentMethod provider verifiedAt')
      .sort({ generatedAt: -1 })
      .skip(skip)
      .limit(limit);
  }

  countInvoices(query) {
    return Invoice.countDocuments(query);
  }

  findInvoiceById(id) {
    return Invoice.findById(id)
      .populate('order', 'orderNumber status totalPrice')
      .populate('payment', 'status amount paymentMethod provider verifiedAt')
      .populate('items.book', 'title slug isbn');
  }

  findInvoiceDocumentById(id) {
    return Invoice.findById(id).select('+document.data');
  }

  findNotifications(query, { skip, limit }) {
    return Notification.find(query)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit);
  }

  countNotifications(query) {
    return Notification.countDocuments(query);
  }

  findNotificationById(notificationId) {
    return Notification.findById(notificationId);
  }

  markNotificationRead(notificationId, userId) {
    return Notification.findOneAndUpdate(
      { _id: notificationId, user: userId },
      { $set: { readAt: new Date() } },
      { returnDocument: 'after' }
    );
  }

  markAllNotificationsRead(userId) {
    return Notification.updateMany({ user: userId, readAt: { $exists: false } }, { $set: { readAt: new Date() } });
  }

  archiveNotification(notificationId, userId) {
    return Notification.findOneAndUpdate(
      { _id: notificationId, user: userId },
      { $set: { status: 'SKIPPED', readAt: new Date() } },
      { returnDocument: 'after', runValidators: true }
    );
  }

  findPayments(query, { skip, limit }, options = {}) {
    let q = Payment.find(query)
      .populate('order', 'orderNumber status totalPrice')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit);
    if (options.includeQR) q = q.select('+qrPayload +qrCodeDataUrl');
    return q;
  }

  countPayments(query) {
    return Payment.countDocuments(query);
  }

  findPaymentById(id, options = {}) {
    let q = Payment.findById(id).populate('order', 'orderNumber status totalPrice');
    if (options.includeQR) q = q.select('+qrPayload +qrCodeDataUrl');
    return q;
  }

  findShipments(query, { skip, limit }) {
    return Shipment.find(query)
      .populate('order', 'orderNumber status totalPrice')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit);
  }

  countShipments(query) {
    return Shipment.countDocuments(query);
  }

  findShipmentById(id) {
    return Shipment.findById(id).populate('order', 'orderNumber status totalPrice');
  }

  async listOwnedBooks(id, field, { skip, limit, sort, title, format }) {
    const user = await User.findById(id).select(field).lean();
    if (!user) return null;
    const filter = { _id: { $in: user[field] || [] }, ...(title && { title }), ...(format && { format }) };
    const [data, total] = await Promise.all([
      Book.find(filter).select('title slug coverImage price mrp discountPrice author ratings reviewCount format stock reservedStock')
        .populate('author', 'name').sort(sort).skip(skip).limit(limit),
      Book.countDocuments(filter)
    ]);
    return { data, total };
  }

  hasWishlistBook(bookId) {
    return Book.exists({ _id: bookId, status: 'published' });
  }

  updateWishlist(userId, bookId, operation) {
    return User.findByIdAndUpdate(userId, { [operation]: { wishlist: bookId } }, { returnDocument: 'after' }).select('wishlist');
  }

  save(user) {
    return user.save();
  }
}

module.exports = new UserRepository();
module.exports.UserRepository = UserRepository;
