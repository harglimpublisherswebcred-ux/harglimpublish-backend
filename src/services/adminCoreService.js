const adminCoreRepository = require('../repositories/adminCoreRepository');
const { sendPublishRequestUpdate } = require('../utils/emailService');
const { prepareInvitation, resendInvitation, invitationStatus } = require('./authorInvitationService');
const authService = require('./authService');
const mongoose = require('mongoose');
const orderService = require('./orderService');
const shipmentService = require('./shipmentService');
const authorAccessService = require('./authorAccessService');
const { isPaidAuthorDashboardAccessEnabled } = require('../config/features');
const { createBaseSlug, slugCandidate, isBookSlugDuplicateError } = require('../utils/bookSlug');
const { royaltyPerCopyFromBook } = require('../utils/royaltyCalculation');
const { normalizeBookLanguage } = require('../utils/bookLanguage');

const notFound = (message) => {
  const error = new Error(message);
  error.statusCode = 404;
  return error;
};

const serviceError = (message, statusCode = 400) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

const pageMeta = (page, limit) => {
  const pageNum = Math.max(parseInt(page, 10) || 1, 1);
  const limitNum = Math.min(Math.max(parseInt(limit, 10) || 20, 1), 100);
  return { pageNum, limitNum, skip: (pageNum - 1) * limitNum };
};

const escapeRegex = (value) => String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const allowedRoles = new Set(['visitor', 'reader', 'author', 'admin']);
const orderStatusMap = {
  Processing: 'PROCESSING',
  Shipped: 'SHIPPED',
  Delivered: 'DELIVERED',
  Cancelled: 'CANCELLED',
};
const allowedOrderStatuses = new Set(['PENDING', 'PROCESSING', 'SHIPPED', 'DELIVERED', 'CANCELLED']);
const allowedPublishStatuses = new Set([
  'PENDING',
  'UNDER_REVIEW',
  'CHANGES_REQUESTED',
  'APPROVED',
  'REJECTED',
  'pending',
  'reviewed',
  'accepted',
  'rejected'
]);

const normalizeFrontendRole = (role) => (role === 'user' ? 'reader' : role);
const emailPattern = /^\w+([.-]?\w+)*@\w+([.-]?\w+)*(\.\w{2,3})+$/;
const normalizeFrontendActive = (status) => {
  if (status === undefined) return undefined;
  if (typeof status === 'boolean') return status;
  if (status === 'Active') return true;
  if (status === 'Suspended') return false;
  return undefined;
};
const normalizeOrderStatus = (status) => orderStatusMap[status] || status;
const hasValue = (value) => value !== undefined && value !== null;
const MAX_BOOK_SLUG_ATTEMPTS = 50;
const allowedBookStatuses = new Set(['draft', 'published', 'archived']);
const allowedBookSortFields = new Set(['createdAt', 'title', 'mrp', 'price', 'stock', 'status']);

const parseBooleanFilter = (value) => {
  if (value === undefined) return undefined;
  if (typeof value === 'boolean') return value;
  const normalized = String(value).trim().toLowerCase();
  if (['true', '1', 'yes'].includes(normalized)) return true;
  if (['false', '0', 'no'].includes(normalized)) return false;
  return undefined;
};

const buildBookSort = (value) => {
  if (!value) return { createdAt: -1 };
  const raw = String(value);
  const direction = raw.startsWith('-') ? -1 : 1;
  const field = raw.replace(/^-/, '');
  if (!allowedBookSortFields.has(field)) return { createdAt: -1 };
  return { [field]: direction };
};

const buildCreatedAtSort = (value) => {
  if (!value) return { createdAt: -1 };
  const raw = String(value);
  if (raw === 'oldest' || raw === 'createdAt') return { createdAt: 1 };
  if (raw === 'newest' || raw === '-createdAt') return { createdAt: -1 };
  return { createdAt: -1 };
};

const normalizeBookPricingInput = (payload = {}) => {
  const data = { ...payload };
  delete data.slug;
  delete data.catalogLanguage;
  if (data.language !== undefined) data.language = normalizeBookLanguage(data.language);
  const hasMrp = hasValue(data.mrp);
  const hasPrice = hasValue(data.price);

  if (hasMrp && hasPrice && Number(data.mrp) !== Number(data.price)) {
    throw serviceError('MRP and legacy price must match');
  }

  if (hasMrp && !hasPrice) data.price = data.mrp;
  if (!hasMrp && hasPrice) data.mrp = data.price;

  return data;
};

const sanitizeUser = (user) => {
  const data = typeof user.toObject === 'function' ? user.toObject() : { ...user };
  delete data.password;
  delete data.passwordResetToken;
  delete data.passwordResetExpires;
  delete data.passwordResetRequestedAt;
  delete data.passwordResetPurpose;
  delete data.authorInvitation;
  return data;
};

const withRoyaltyPerCopy = (book) => {
  const data = typeof book.toObject === 'function' ? book.toObject() : { ...book };
  const royaltyPerCopy = royaltyPerCopyFromBook(data);
  return { ...data, ...(royaltyPerCopy !== null && { royaltyPerCopy }) };
};

class AdminCoreService {
  constructor(repository = adminCoreRepository) {
    this.repository = repository;
  }

  async getAnalytics() {
    const revenueAgg = await this.repository.getRevenueAggregation();
    const booksSoldAgg = await this.repository.getBooksSoldAggregation();
    return {
      totalRevenue: revenueAgg.length > 0 ? revenueAgg[0].totalRevenue : 0,
      totalOrders: await this.repository.countOrders(),
      totalBooksSold: booksSoldAgg.length > 0 ? booksSoldAgg[0].totalBooksSold : 0,
      totalBooks: await this.repository.countBooks(),
      totalUsers: await this.repository.countUsers()
    };
  }

  async listUsers(filters = {}) {
    const { pageNum, limitNum, skip } = pageMeta(filters.page, filters.limit);
    const query = {};
    if (filters.role) query.role = filters.role;
    if (filters.isActive !== undefined) query.isActive = String(filters.isActive) === 'true';
    if (filters.search || filters.q) {
      const term = filters.search || filters.q;
      if (typeof term !== 'string' || term.length > 100) throw serviceError('Invalid user search');
      const regex = new RegExp(escapeRegex(term.trim()), 'i');
      query.$or = [{ name: regex }, { email: regex }];
    }
    const [data, total] = await Promise.all([
      this.repository.listUsers(query, { skip, limit: limitNum }),
      this.repository.countUsersByQuery(query)
    ]);
    return { data, pagination: { total, page: pageNum, limit: limitNum, pages: Math.ceil(total / limitNum) } };
  }

  async listBooks(filters = {}) {
    const { pageNum, limitNum, skip } = pageMeta(filters.page, filters.limit);
    const query = {};

    if (filters.status && allowedBookStatuses.has(String(filters.status).toLowerCase())) {
      query.status = String(filters.status).toLowerCase();
    }
    if (filters.category) query.category = filters.category;
    if (filters.author) query.author = filters.author;

    ['isFeatured', 'isBestseller', 'isNewRelease'].forEach((field) => {
      const parsed = parseBooleanFilter(filters[field]);
      if (parsed !== undefined) query[field] = parsed;
    });

    if (filters.search || filters.q) {
      const regex = new RegExp(escapeRegex(filters.search || filters.q), 'i');
      query.$or = [{ title: regex }, { description: regex }, { isbn: regex }, { slug: regex }];
    }

    const [data, total] = await Promise.all([
      this.repository.listBooks(query, { skip, limit: limitNum, sort: buildBookSort(filters.sort) }),
      this.repository.countBooksByQuery(query)
    ]);

    return { data: data.map(withRoyaltyPerCopy), pagination: { total, page: pageNum, limit: limitNum, pages: Math.ceil(total / limitNum) } };
  }

  async getBook(id) {
    const book = await this.repository.findBookById(id);
    if (!book) throw notFound('Book not found');
    return withRoyaltyPerCopy(book);
  }

  async getUser(id) {
    const user = await this.repository.findUserById(id, { includeInvitation: true });
    if (!user) throw notFound('User not found');
    return { ...sanitizeUser(user), ...(user.authorInvitation && invitationStatus(user)) };
  }

  async createUser(payload = {}, actor) {
    const name = payload.name ? String(payload.name).trim() : '';
    const email = payload.email ? String(payload.email).trim().toLowerCase() : '';
    const password = payload.password ? String(payload.password) : '';
    const role = normalizeFrontendRole(payload.role || 'reader');
    const isActive = payload.isActive !== undefined || payload.status !== undefined
      ? normalizeFrontendActive(payload.isActive !== undefined ? payload.isActive : payload.status)
      : true;

    if (!name) throw serviceError('Name is required');
    if (!email) throw serviceError('Email is required');
    if (!emailPattern.test(email)) throw serviceError('Please add a valid email');
    const isAuthorInvite = role === 'author' && !password;
    if (!isAuthorInvite && (!password || password.length < 6)) {
      throw serviceError('Password must be at least 6 characters');
    }
    if (!allowedRoles.has(role)) throw serviceError('Invalid user role');
    if (isActive === undefined) throw serviceError('Invalid user status');

    const reuseAuthor = (existing) => {
      if (!isAuthorInvite || existing?.role !== 'author') throw serviceError('User with this email already exists', 409);
      return { ...sanitizeUser(existing), reused: true,
        ...(existing.authorInvitation && invitationStatus(existing)) };
    };
    const existing = await this.repository.findUserByEmail(email);
    if (existing) return reuseAuthor(existing);

    try {
      const needsEntitlement = role === 'author' && actor && isPaidAuthorDashboardAccessEnabled();
      let user = await this.repository.createUser({
        name,
        email,
        ...(password && { password }),
        role,
        isActive,
        ...(isAuthorInvite && isActive && !needsEntitlement && prepareInvitation(email))
      });

      if (needsEntitlement) {
        try {
          await authorAccessService.adminGrantEntitlement(actor, user._id, 'Granted during admin author creation');
        } catch (error) {
          await this.repository.deleteUserById(user._id);
          throw error;
        }
        if (isAuthorInvite && isActive) user = await resendInvitation(user) || user;
      }

      return {
        ...sanitizeUser(user),
        ...(user.authorInvitation && invitationStatus(user))
      };
    } catch (error) {
      if (error && error.code === 11000) {
        return reuseAuthor(await this.repository.findUserByEmail(email));
      }
      throw error;
    }
  }

  async resendAuthorInvite(id) {
    const user = await this.repository.findUserForInvitation(id);
    if (!user) throw notFound('User not found');
    if (user.role !== 'author') throw serviceError('Only author invitations can be resent');
    if (user.password) throw serviceError('User has already set a password', 409);
    if (user.isActive === false) throw serviceError('Inactive authors cannot receive invitations', 409);

    const updated = await resendInvitation(user) || await this.repository.findUserForInvitation(id);
    if (!updated || updated.password || updated.role !== 'author' || updated.isActive === false) {
      throw serviceError('Author is no longer eligible for an invitation', 409);
    }
    return { _id: updated._id, name: updated.name, email: updated.email, role: updated.role, ...invitationStatus(updated) };
  }

  async updateUserRole(id, role) {
    role = normalizeFrontendRole(role);
    if (!allowedRoles.has(role)) throw serviceError('Invalid user role');
    const user = await this.repository.updateUser(id, { role });
    if (!user) throw notFound('User not found');
    return user;
  }

  async updateUserStatus(id, isActive) {
    isActive = normalizeFrontendActive(isActive);
    if (isActive === undefined) throw serviceError('isActive is required');
    const user = await this.repository.updateUser(id, { isActive });
    if (!user) throw notFound('User not found');
    return user;
  }


  async updateUser(id, updates = {}) {
    const data = {};
    if (updates.role !== undefined) {
      const role = normalizeFrontendRole(updates.role);
      if (!allowedRoles.has(role)) throw serviceError('Invalid user role');
      data.role = role;
    }
    if (updates.isActive !== undefined || updates.status !== undefined) {
      const isActive = normalizeFrontendActive(updates.isActive !== undefined ? updates.isActive : updates.status);
      if (isActive === undefined) throw serviceError('Invalid user status');
      data.isActive = isActive;
    }
    if (Object.keys(data).length === 0) throw serviceError('No supported user fields provided');
    const user = await this.repository.updateUser(id, data);
    if (!user) throw notFound('User not found');
    return user;
  }
  async resetUserPassword(id, password) {
    if (!mongoose.isObjectIdOrHexString(id)) throw notFound('User not found');
    const user = await authService.replacePassword({ _id: id }, password);
    if (!user) throw notFound('User not found');
    return { _id: user._id, email: user.email, role: user.role };
  }

  async deleteUser(id, actor) {
    if (actor && String(actor._id || actor.id) === String(id)) {
      throw serviceError('Admin cannot delete their own account');
    }

    const user = await this.repository.updateUser(id, { isActive: false });
    if (!user) throw notFound('User not found');
    return { success: true, message: 'User deactivated', data: user };
  }

  async createBook(data, actor) {
    const book = await this.createBookWithServerSlug({
      ...normalizeBookPricingInput(data),
      author: data.author || actor._id
    });

    if (data.author && actor && isPaidAuthorDashboardAccessEnabled()) {
      const assignedAuthor = await this.repository.findUserById(data.author);
      if (assignedAuthor?.role === 'author') {
        try {
          await authorAccessService.adminGrantEntitlement(actor, assignedAuthor._id, 'Granted when admin assigned a book');
        } catch (error) {
          await this.repository.deleteBook(book._id);
          throw error;
        }
      }
    }

    return book;
  }

  async createBookWithServerSlug(data) {
    const baseSlug = createBaseSlug(data.title);

    for (let attempt = 0; attempt < MAX_BOOK_SLUG_ATTEMPTS; attempt += 1) {
      const slug = slugCandidate(baseSlug, attempt);
      const existing = await this.repository.findBookBySlug(slug);
      if (existing) continue;

      try {
        return withRoyaltyPerCopy(await this.repository.createBook({ ...data, slug }));
      } catch (error) {
        if (isBookSlugDuplicateError(error)) continue;
        throw error;
      }
    }

    throw serviceError('Unable to generate a unique book slug', 409);
  }

  async updateBook(id, data) {
    const book = await this.repository.updateBook(id, normalizeBookPricingInput(data));
    if (!book) throw notFound('Book not found');
    return withRoyaltyPerCopy(book);
  }

  async deleteBook(id) {
    const book = await this.repository.deleteBook(id);
    if (!book) throw notFound('Book not found');
    return { success: true, message: 'Book removed' };
  }

  async listOrders(filters = {}) {
    const { pageNum, limitNum, skip } = pageMeta(filters.page, filters.limit);
    const query = {};

    if (filters.status) {
      const status = normalizeOrderStatus(filters.status);
      if (allowedOrderStatuses.has(status)) query.status = status;
    }

    if (filters.user) query.user = filters.user;

    if (filters.search || filters.q || filters.customer) {
      const search = filters.search || filters.q || filters.customer;
      const regex = new RegExp(escapeRegex(search), 'i');
      const users = await this.repository.findUsersForAdminSearch(regex, { limit: 50 });
      query.$or = [
        { orderNumber: regex },
        { 'shippingAddress.fullName': regex },
        { 'shippingAddress.city': regex },
        { user: { $in: users.map((user) => user._id) } }
      ];
    }

    const [data, total] = await Promise.all([
      this.repository.listOrders(query, { skip, limit: limitNum, sort: buildCreatedAtSort(filters.sort) }),
      this.repository.countOrdersByQuery(query)
    ]);
    const shipments = await this.repository.findShipmentsByOrderIds(data.map((order) => order._id));
    const shipmentByOrder = new Map();
    shipments.forEach((shipment) => {
      const key = String(shipment.order);
      if (!shipmentByOrder.has(key)) shipmentByOrder.set(key, shipment);
    });
    const orders = data.map((order) => ({ ...order, shipment: shipmentByOrder.get(String(order._id)) || null }));

    return { data: orders, pagination: { total, page: pageNum, limit: limitNum, pages: Math.ceil(total / limitNum) } };
  }

  async updateOrderStatus(id, status, actor) {
    status = normalizeOrderStatus(status);
    if (!allowedOrderStatuses.has(status)) throw serviceError('Invalid order status');
    if (!mongoose.isObjectIdOrHexString(id)) throw notFound('Order not found');
    const order = await this.repository.findOrderById(id);
    if (!order) throw notFound('Order not found');
    if (order.status === status) return order;
    if (status === 'CANCELLED') return orderService.cancelOrder(id, actor);
    const next = { PENDING: 'PROCESSING', PROCESSING: 'SHIPPED', SHIPPED: 'DELIVERED' };
    if (!order.isPaid || next[order.status] !== status) throw serviceError('Invalid order status transition', 409);
    if (status === 'SHIPPED' || status === 'DELIVERED') {
      const shipment = await shipmentService.getShipmentByOrder(id);
      if (shipment) {
        await shipmentService.updateStatus(shipment._id, { status: status === 'SHIPPED' ? 'IN_TRANSIT' : 'DELIVERED' },
          { actor: { userId: actor._id }, actorType: 'ADMIN' });
        return this.repository.findOrderById(id);
      }
    }
    const updated = await this.repository.transitionPaidOrder(id, order.status, status);
    if (!updated) throw serviceError('Order changed before the status update', 409);
    return updated;
  }

  async listPublishRequests(filters = {}) {
    const { pageNum, limitNum, skip } = pageMeta(filters.page, filters.limit);
    const query = {};

    if (filters.status && allowedPublishStatuses.has(String(filters.status))) {
      query.status = String(filters.status);
    }

    if (filters.user) query.user = filters.user;

    if (filters.search || filters.q || filters.author) {
      const search = filters.search || filters.q || filters.author;
      const regex = new RegExp(escapeRegex(search), 'i');
      const users = await this.repository.findUsersForAdminSearch(regex, { limit: 50 });
      query.$or = [
        { title: regex },
        { genre: regex },
        { adminNotes: regex },
        { user: { $in: users.map((user) => user._id) } }
      ];
    }

    const [data, total] = await Promise.all([
      this.repository.listPublishRequests(query, { skip, limit: limitNum, sort: buildCreatedAtSort(filters.sort) }),
      this.repository.countPublishRequestsByQuery(query)
    ]);

    return { data, pagination: { total, page: pageNum, limit: limitNum, pages: Math.ceil(total / limitNum) } };
  }

  async updatePublishRequestStatus(id, status, actor) {
    if (['APPROVED', 'accepted', 'approved'].includes(status)) return this.approveAndPublishBook(actor, id);
    if (!allowedPublishStatuses.has(status)) throw serviceError('Invalid publishing status');
    const request = await this.repository.updatePublishRequestStatus(id, status);
    if (!request) throw notFound('Request not found');
    if (request.user) sendPublishRequestUpdate(request.user, request, status);
    return request;
  }

  async requestChangesOnPublishRequest(adminUser, id, reason = 'Changes requested by editor') {
    const request = await this.repository.findPublishRequestById(id);
    if (!request) throw notFound('Publish request not found');

    const updated = await this.repository.updatePublishRequestDetails(id, {
      status: 'CHANGES_REQUESTED',
      adminNotes: reason,
      reviewedBy: adminUser._id,
      reviewedAt: new Date()
    });

    if (updated.user) sendPublishRequestUpdate(updated.user, updated, 'CHANGES_REQUESTED');
    return updated;
  }

  async rejectPublishRequest(adminUser, id, reason = 'Publish request rejected') {
    const request = await this.repository.findPublishRequestById(id);
    if (!request) throw notFound('Publish request not found');

    const updated = await this.repository.updatePublishRequestDetails(id, {
      status: 'REJECTED',
      adminNotes: reason,
      reviewedBy: adminUser._id,
      reviewedAt: new Date()
    });

    if (updated.user) sendPublishRequestUpdate(updated.user, updated, 'REJECTED');
    return updated;
  }

  async approveAndPublishBook(adminUser, id, notes = 'Approved and published') {
    if (!mongoose.isObjectIdOrHexString(id)) throw notFound('Publish request not found');
    const { updated, notify } = await mongoose.connection.transaction(async (session) => {
      const request = await this.repository.findPublishRequestById(id, session);
      if (!request) throw notFound('Publish request not found');
      if (request.book && request.book.status !== 'published') {
        const book = await this.repository.updateBook(request.book._id || request.book, { status: 'published' }, session);
        if (!book) throw notFound('Linked book not found');
      }
      if (request.status === 'APPROVED') return { updated: request, notify: false };
      const updated = await this.repository.updatePublishRequestDetails(id, {
        status: 'APPROVED', adminNotes: notes, reviewedBy: adminUser._id, reviewedAt: new Date()
      }, session);
      return { updated, notify: true };
    });
    if (notify && updated.user) sendPublishRequestUpdate(updated.user, updated, 'APPROVED');
    return updated;
  }

  async getAdminDashboardOverview() {
    const AuthorApplication = require('../models/AuthorApplication');
    const PublishRequest = require('../models/PublishRequest');
    const Payment = require('../models/Payment');
    const Order = require('../models/Order');
    const Book = require('../models/Book');
    const User = require('../models/User');
    const RoyaltySettlement = require('../models/RoyaltySettlement');

    const [
      pendingAuthorApplications,
      pendingPublishRequests,
      paymentsAwaitingVerification,
      orderPaymentsAwaitingVerification,
      authorAccessPaymentsAwaitingVerification,
      ordersRequiringAction,
      activeAuthors,
      publishedBooks,
      royaltySettlementsAwaitingApproval,
      royaltySettlementsAwaitingPayment
    ] = await Promise.all([
      AuthorApplication.countDocuments({ status: { $in: ['pending', 'PENDING'] } }),
      PublishRequest.countDocuments({ status: { $in: ['pending', 'PENDING', 'submitted', 'SUBMITTED', 'under_review', 'UNDER_REVIEW'] } }),
      Payment.countDocuments({ status: { $in: ['VERIFICATION_PENDING', 'SUBMITTED'] } }),
      Payment.countDocuments({ purpose: 'ORDER_PURCHASE', status: { $in: ['VERIFICATION_PENDING', 'SUBMITTED'] } }),
      Payment.countDocuments({ purpose: 'AUTHOR_ACCESS', status: { $in: ['VERIFICATION_PENDING', 'SUBMITTED'] } }),
      Order.countDocuments({ status: { $in: ['PENDING', 'PROCESSING'] } }),
      User.countDocuments({ role: 'author' }),
      Book.countDocuments({ status: 'published' }),
      RoyaltySettlement.countDocuments({ status: { $in: ['DRAFT', 'READY_FOR_APPROVAL'] } }),
      RoyaltySettlement.countDocuments({ status: { $in: ['APPROVED', 'PAYMENT_PENDING'] } })
    ]);

    return {
      operationalCounts: {
        pendingAuthorApplications,
        pendingPublishRequests,
        paymentsAwaitingVerification,
        orderPaymentsAwaitingVerification,
        authorAccessPaymentsAwaitingVerification,
        ordersRequiringAction,
        activeAuthors,
        publishedBooks,
        royaltySettlementsAwaitingApproval,
        royaltySettlementsAwaitingPayment
      }
    };
  }

  async getAdminAuthorDetail(authorId) {
    const User = require('../models/User');
    const AuthorApplication = require('../models/AuthorApplication');
    const AuthorAccessEntitlement = require('../models/AuthorAccessEntitlement');
    const Book = require('../models/Book');
    const PublishRequest = require('../models/PublishRequest');
    const authorDashboardService = require('./authorDashboardService');

    const user = await User.findById(authorId).select('-password').lean();
    if (!user || user.role !== 'author') {
      throw notFound('Author not found');
    }

    const [application, entitlement, publishedBookCount, draftBookCount, publishRequestCount, dashboardSummary] = await Promise.all([
      AuthorApplication.findOne({ user: authorId }).sort('-createdAt').lean(),
      AuthorAccessEntitlement.findOne({ user: authorId }).lean(),
      Book.countDocuments({ author: authorId, status: 'published' }),
      Book.countDocuments({ author: authorId, status: { $ne: 'published' } }),
      PublishRequest.countDocuments({ user: authorId }),
      authorDashboardService.getDashboardSummary(authorId, { role: 'admin' })
    ]);

    return {
      author: {
        id: user._id.toString(),
        _id: user._id.toString(),
        name: user.name,
        email: user.email,
        role: user.role,
        isActive: user.isActive,
        authorApprovalStatus: user.authorApprovalStatus || 'approved',
        createdAt: user.createdAt
      },
      application: application ? {
        id: application._id.toString(),
        status: application.status,
        submittedAt: application.createdAt,
        reviewedAt: application.reviewedAt || null
      } : null,
      entitlement: entitlement ? {
        id: entitlement._id.toString(),
        status: entitlement.status,
        grantedAt: entitlement.grantedAt,
        source: entitlement.source
      } : null,
      bookCounts: {
        published: publishedBookCount,
        drafts: draftBookCount,
        total: publishedBookCount + draftBookCount
      },
      publishRequestCount,
      royalties: dashboardSummary.royalties
    };
  }
}

module.exports = new AdminCoreService();
module.exports.AdminCoreService = AdminCoreService;
