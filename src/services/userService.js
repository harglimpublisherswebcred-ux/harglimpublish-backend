const userRepository = require('../repositories/userRepository');
const mongoose = require('mongoose');
const { URL } = require('url');

const resolveUserId = (requestedId, actor) => (requestedId === 'me' ? actor.id || actor._id : requestedId);

const authorizeUser = (requestedId, actor, adminAllowed = true) => {
  const resolvedId = resolveUserId(requestedId, actor);
  if (String(actor.id || actor._id) !== String(resolvedId) && (!adminAllowed || actor.role !== 'admin')) {
    const error = new Error('Not authorized');
    error.statusCode = 403;
    throw error;
  }
  return resolvedId;
};

const userNotFound = () => {
  const error = new Error('User not found');
  error.statusCode = 404;
  return error;
};

const pageMeta = (page, limit) => {
  const pageNum = Math.max(parseInt(page, 10) || 1, 1);
  const limitNum = Math.min(Math.max(parseInt(limit, 10) || 10, 1), 100);
  return { pageNum, limitNum, skip: (pageNum - 1) * limitNum };
};

const optionalString = (value) => {
  if (value === undefined || value === null) return undefined;
  const trimmed = String(value).trim();
  return trimmed || undefined;
};

const authorProfilePicture = (value, current) => {
  if (value === null || value === '') return '';
  if (typeof value === 'string') {
    const picture = value.trim();
    if (!picture || picture === current) return picture;
    try {
      const url = new URL(picture);
      const parts = url.pathname.split('/');
      const [, cloud, resource, action, version, folder, collection, filename] = parts;
      if (url.origin === 'https://res.cloudinary.com' && !url.username && !url.password && !url.search && !url.hash
        && cloud === process.env.CLOUDINARY_CLOUD_NAME && resource === 'image' && action === 'upload'
        && /^v\d+$/.test(version) && folder === 'harglim' && collection === 'images'
        && /^[\w.-]+\.(jpe?g|png|webp|gif)$/i.test(filename) && parts.length === 8) return picture;
    } catch {
      // Invalid URLs use the same validation response as unapproved storage references.
    }
  }
  const error = new Error('profilePicture must be an image uploaded to the configured Cloudinary account');
  error.statusCode = 400;
  throw error;
};

const maskAccountNumber = (value = '') => {
  const str = String(value || '').replace(/\s+/g, '');
  if (!str) return '';
  const tail = str.slice(-4);
  return `${'*'.repeat(Math.max(str.length - 4, 0))}${tail}`;
};

const publicPayoutDetails = (details = {}) => ({
  accountHolderName: details.accountHolderName || '',
  bankName: details.bankName || '',
  accountNumberMasked: maskAccountNumber(details.accountNumber),
  ifscCode: details.ifscCode || '',
  upiId: details.upiId || '',
  updatedAt: details.updatedAt
});

const normalizeSavedAddresses = (payload) => {
  const addresses = Array.isArray(payload) ? payload : payload?.addresses;
  if (!Array.isArray(addresses)) {
    const error = new Error('addresses must be an array');
    error.statusCode = 400;
    throw error;
  }
  if (addresses.length > 10) {
    const error = new Error('A maximum of 10 saved addresses is allowed');
    error.statusCode = 400;
    throw error;
  }

  let defaultAssigned = false;
  return addresses.map((address, index) => {
    const required = ['fullName', 'addressLine1', 'city', 'postalCode', 'country'];
    if (!address || required.some((field) => !String(address[field] || '').trim())) {
      const error = new Error(`Address ${index + 1} must include fullName, addressLine1, city, postalCode and country`);
      error.statusCode = 400;
      throw error;
    }
    if (address._id && !mongoose.isValidObjectId(address._id)) {
      const error = new Error(`Address ${index + 1} has an invalid id`);
      error.statusCode = 400;
      throw error;
    }

    const wantsDefault = address.isDefault === true && !defaultAssigned;
    if (wantsDefault) defaultAssigned = true;
    return {
      ...(address._id && { _id: address._id }),
      label: String(address.label || 'Address').trim(),
      fullName: String(address.fullName).trim(),
      addressLine1: String(address.addressLine1).trim(),
      addressLine2: String(address.addressLine2 || '').trim(),
      city: String(address.city).trim(),
      state: String(address.state || '').trim(),
      postalCode: String(address.postalCode).trim(),
      country: String(address.country).trim(),
      phone: String(address.phone || address.mobile || address.mobileNumber || '').trim(),
      email: String(address.email || '').trim().toLowerCase(),
      isDefault: wantsDefault,
    };
  }).map((address, index) => ({
    ...address,
    isDefault: defaultAssigned ? address.isDefault : index === 0,
  }));
};

class UserService {
  constructor(repository = userRepository) {
    this.repository = repository;
  }


  async getProfile(actor) {
    const userId = actor.id || actor._id;
    const user = await this.repository.findById(userId);
    if (!user) throw userNotFound();
    return {
      _id: user._id,
      name: user.name,
      email: user.email,
      role: user.role,
      isActive: user.isActive,
      profilePicture: user.profilePicture,
      wishlist: user.wishlist,
      library: user.library,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
    };
  }
  async getStats(userId, actor) {
    userId = authorizeUser(userId, actor);
    const user = await this.repository.findById(userId);
    if (!user) throw userNotFound();
    return {
      totalOrders: await this.repository.countOrders(user._id),
      wishlistCount: user.wishlist.length,
      libraryCount: user.library.length
    };
  }

  async getSavedAddresses(actor) {
    const user = await this.repository.findById(actor.id || actor._id);
    if (!user) throw userNotFound();
    return user.addresses || [];
  }

  async replaceSavedAddresses(actor, payload) {
    const user = await this.repository.findById(actor.id || actor._id);
    if (!user) throw userNotFound();
    user.addresses = normalizeSavedAddresses(payload);
    await this.repository.save(user);
    return user.addresses;
  }

  async updateProfile(userId, actor, updates = {}) {
    userId = authorizeUser(userId, actor);
    const user = await this.repository.findById(userId);
    if (!user) throw userNotFound();
    if (updates.name) user.name = updates.name;
    if (Object.prototype.hasOwnProperty.call(updates, 'profilePicture')) {
      user.profilePicture = user.role === 'author'
        ? authorProfilePicture(updates.profilePicture, user.profilePicture)
        : optionalString(updates.profilePicture) || '';
    }
    await this.repository.save(user);
    return {
      _id: user._id,
      name: user.name,
      email: user.email,
      role: user.role,
      profilePicture: user.profilePicture
    };
  }

  async updateAuthorProfile(authorId, actor, updates = {}) {
    authorId = authorizeUser(authorId, actor);
    const user = await this.repository.findById(authorId);
    if (!user) throw userNotFound();
    if (user.role !== 'author') {
      const error = new Error('Target user must be an approved author');
      error.statusCode = 403;
      throw error;
    }

    const name = optionalString(updates.name);
    const hasBio = Object.prototype.hasOwnProperty.call(updates, 'bio');
    const hasProfilePicture = Object.prototype.hasOwnProperty.call(updates, 'profilePicture')
      || Object.prototype.hasOwnProperty.call(updates, 'profileImage');
    const profilePictureValue = Object.prototype.hasOwnProperty.call(updates, 'profilePicture')
      ? updates.profilePicture
      : updates.profileImage;

    if (name) user.name = name;
    if (hasBio) user.bio = optionalString(updates.bio) || '';
    if (hasProfilePicture) user.profilePicture = authorProfilePicture(profilePictureValue, user.profilePicture);

    await this.repository.save(user);
    return {
      _id: user._id,
      name: user.name,
      email: user.email,
      role: user.role,
      bio: user.bio || '',
      profilePicture: user.profilePicture || '',
      profileImage: user.profilePicture || ''
    };
  }

  async updateAuthorPaymentDetails(authorId, actor, updates = {}) {
    authorId = authorizeUser(authorId, actor);
    const user = await this.repository.findByIdWithPayoutDetails(authorId);
    if (!user) throw userNotFound();
    if (user.role !== 'author' && actor.role !== 'admin') {
      const error = new Error('Target user must be an approved author');
      error.statusCode = 403;
      throw error;
    }

    const source = updates.paymentDetails || updates.payoutDetails || updates;
    const current = user.payoutDetails && typeof user.payoutDetails.toObject === 'function'
      ? user.payoutDetails.toObject()
      : (user.payoutDetails || {});
    const nextValue = (field) => Object.prototype.hasOwnProperty.call(source, field)
      ? (optionalString(source[field]) || '')
      : (current[field] || '');
    const payoutDetails = {
      accountHolderName: nextValue('accountHolderName'),
      bankName: nextValue('bankName'),
      accountNumber: nextValue('accountNumber'),
      ifscCode: nextValue('ifscCode'),
      upiId: nextValue('upiId'),
      updatedAt: new Date()
    };

    if (!payoutDetails.upiId && !(payoutDetails.accountHolderName && payoutDetails.bankName && payoutDetails.accountNumber && payoutDetails.ifscCode)) {
      const error = new Error('Provide either UPI ID or complete bank account details');
      error.statusCode = 400;
      throw error;
    }

    user.payoutDetails = payoutDetails;
    await this.repository.save(user);
    return publicPayoutDetails(user.payoutDetails || {});
  }

  async getAuthorPaymentDetails(actor) {
    if (!actor || !['author', 'admin'].includes(actor.role)) {
      const error = new Error('Author access required');
      error.statusCode = 403;
      throw error;
    }

    const user = await this.repository.findByIdWithPayoutDetails(actor.id || actor._id);
    if (!user) throw userNotFound();
    return publicPayoutDetails(user.payoutDetails || {});
  }

  async getOrders(userId, actor, filters = {}) {
    userId = authorizeUser(userId, actor);
    const { pageNum, limitNum, skip } = pageMeta(filters.page, filters.limit);
    const query = { user: userId };
    if (filters.status && filters.status !== 'all') query.status = filters.status;
    const data = await this.repository.findOrders(query, { skip, limit: limitNum });
    const total = await this.repository.countOrdersByQuery(query);
    return { data, pagination: { total, page: pageNum, pages: Math.ceil(total / limitNum) } };
  }

  getWishlist(userId, actor, filters) {
    return this.getBookCollection(userId, actor, 'wishlist', filters);
  }

  getLibrary(userId, actor, filters) {
    return this.getBookCollection(userId, actor, 'library', filters);
  }

  async getBookCollection(userId, actor, field, { page, limit = 100, q, search, sort = 'newest', format } = {}) {
    userId = authorizeUser(userId, actor, false);
    const ordering = new Map([['newest', { createdAt: -1, _id: -1 }], ['oldest', { createdAt: 1, _id: 1 }],
      ['title', { title: 1, _id: 1 }], ['-title', { title: -1, _id: 1 }]]);
    const term = q ?? search ?? '';
    if (!ordering.has(sort) || typeof term !== 'string' || term.length > 100
      || (format !== undefined && !['paperback', 'hardcover', 'ebook', 'audiobook', 'digital'].includes(format))) {
      const error = new Error('Invalid collection search, sort, or format');
      error.statusCode = 400;
      throw error;
    }
    const { pageNum, limitNum, skip } = pageMeta(page, limit);
    const title = term.trim() ? new RegExp(term.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i') : undefined;
    const pageResult = await this.repository.listOwnedBooks(userId, field, {
      skip, limit: limitNum, sort: ordering.get(sort), title, format: format === 'digital' ? { $in: ['ebook', 'audiobook'] } : format
    });
    if (!pageResult) throw userNotFound();
    const { data, total } = pageResult;
    return { data, pagination: { total, page: pageNum, limit: limitNum, pages: Math.ceil(total / limitNum) } };
  }

  async getInvoices(userId, actor, filters = {}) {
    userId = authorizeUser(userId, actor);
    const { pageNum, limitNum, skip } = pageMeta(filters.page, filters.limit);
    const query = { customer: userId };
    if (filters.status) query.status = filters.status;
    const data = await this.repository.findInvoices(query, { skip, limit: limitNum });
    const total = await this.repository.countInvoices(query);
    return { data, pagination: { total, page: pageNum, pages: Math.ceil(total / limitNum) } };
  }

  async getInvoice(userId, actor, invoiceId) {
    userId = authorizeUser(userId, actor);
    const invoice = await this.repository.findInvoiceById(invoiceId);
    if (!invoice || String(invoice.customer) !== String(userId)) {
      const error = new Error('Invoice not found');
      error.statusCode = 404;
      throw error;
    }
    return invoice;
  }

  async getInvoiceDocument(userId, actor, invoiceId) {
    userId = authorizeUser(userId, actor);
    const invoice = await this.repository.findInvoiceDocumentById(invoiceId);
    if (!invoice || String(invoice.customer) !== String(userId) || !invoice.document || !invoice.document.data) {
      const error = new Error('Invoice document not found');
      error.statusCode = 404;
      throw error;
    }
    return {
      buffer: invoice.document.data,
      contentType: invoice.document.contentType || 'application/pdf',
      fileName: invoice.document.fileName || `${invoice.invoiceNumber || 'invoice'}.pdf`
    };
  }

  async getNotifications(userId, actor, filters = {}) {
    userId = authorizeUser(userId, actor);
    const { pageNum, limitNum, skip } = pageMeta(filters.page, filters.limit);
    const query = { user: userId };
    if (filters.status) query.status = filters.status;
    if (filters.unread === 'true') query.readAt = { $exists: false };
    const data = await this.repository.findNotifications(query, { skip, limit: limitNum });
    const total = await this.repository.countNotifications(query);
    return { data, pagination: { total, page: pageNum, pages: Math.ceil(total / limitNum) } };
  }

  async markNotificationRead(userId, actor, notificationId) {
    userId = authorizeUser(userId, actor, false);
    const notification = await this.repository.markNotificationRead(notificationId, userId);
    if (!notification) {
      const error = new Error('Notification not found');
      error.statusCode = 404;
      throw error;
    }
    return notification;
  }

  async getPaymentAttempts(userId, actor, filters = {}) {
    userId = authorizeUser(userId, actor);
    const { pageNum, limitNum, skip } = pageMeta(filters.page, filters.limit);
    const query = { user: userId };
    if (filters.order) query.order = filters.order;
    if (filters.status) query.status = filters.status;
    const data = await this.repository.findPayments(query, { skip, limit: limitNum }, { includeQR: filters.includeQR === 'true' });
    const total = await this.repository.countPayments(query);
    return { data, pagination: { total, page: pageNum, pages: Math.ceil(total / limitNum) } };
  }

  async getPayment(userId, actor, paymentId) {
    userId = authorizeUser(userId, actor);
    const payment = await this.repository.findPaymentById(paymentId, { includeQR: true });
    if (!payment || String(payment.user) !== String(userId)) {
      const error = new Error('Payment not found');
      error.statusCode = 404;
      throw error;
    }
    return payment;
  }

  async getOrderPayments(userId, actor, orderId, filters = {}) {
    userId = authorizeUser(userId, actor);
    const { pageNum, limitNum, skip } = pageMeta(filters.page, filters.limit);
    const query = { user: userId, order: orderId };
    const data = await this.repository.findPayments(query, { skip, limit: limitNum }, { includeQR: true });
    const total = await this.repository.countPayments(query);
    return { data, pagination: { total, page: pageNum, pages: Math.ceil(total / limitNum) } };
  }

  async getShipments(userId, actor, filters = {}) {
    userId = authorizeUser(userId, actor);
    const { pageNum, limitNum, skip } = pageMeta(filters.page, filters.limit);
    const query = { customer: userId };
    if (filters.status) query.status = String(filters.status).toUpperCase();
    const data = await this.repository.findShipments(query, { skip, limit: limitNum });
    const total = await this.repository.countShipments(query);
    return { data, pagination: { total, page: pageNum, pages: Math.ceil(total / limitNum) } };
  }

  async getShipment(userId, actor, shipmentId) {
    userId = authorizeUser(userId, actor);
    const shipment = await this.repository.findShipmentById(shipmentId);
    if (!shipment || String(shipment.customer) !== String(userId)) {
      const error = new Error('Shipment not found');
      error.statusCode = 404;
      throw error;
    }
    return shipment;
  }

  async getNotification(userId, actor, notificationId) {
    userId = authorizeUser(userId, actor, false);
    const notification = await this.repository.findNotificationById(notificationId);
    if (!notification || String(notification.user) !== String(userId)) {
      const error = new Error('Notification not found');
      error.statusCode = 404;
      throw error;
    }
    return notification;
  }

  async markAllNotificationsRead(userId, actor) {
    userId = authorizeUser(userId, actor, false);
    await this.repository.markAllNotificationsRead(userId);
    return { message: 'Notifications marked as read' };
  }

  async archiveNotification(userId, actor, notificationId) {
    userId = authorizeUser(userId, actor, false);
    const notification = await this.repository.archiveNotification(notificationId, userId);
    if (!notification) {
      const error = new Error('Notification not found');
      error.statusCode = 404;
      throw error;
    }
    return notification;
  }
  async addToWishlist(userId, actor, bookId) {
    userId = authorizeUser(userId, actor, false);
    if (!mongoose.isObjectIdOrHexString(bookId) || !(await this.repository.hasWishlistBook(bookId))) {
      const error = new Error('Published book not found');
      error.statusCode = 404;
      throw error;
    }
    const user = await this.repository.updateWishlist(userId, bookId, '$addToSet');
    if (!user) throw userNotFound();
    return user.wishlist;
  }

  async removeFromWishlist(userId, actor, bookId) {
    userId = authorizeUser(userId, actor, false);
    if (!mongoose.isObjectIdOrHexString(bookId)) {
      const error = new Error('Invalid book ID');
      error.statusCode = 400;
      throw error;
    }
    const user = await this.repository.updateWishlist(userId, bookId, '$pull');
    if (!user) throw userNotFound();
    return user.wishlist;
  }
}

module.exports = new UserService();
module.exports.UserService = UserService;

