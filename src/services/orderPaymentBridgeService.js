const crypto = require('crypto');
const mongoose = require('mongoose');
const Order = require('../models/Order');
const Book = require('../models/Book');
const User = require('../models/User');
const paymentService = require('./paymentService');
const inventoryService = require('./inventoryService');
const eventBus = require('../events/eventBus');
const { royaltyPerCopyFromBook } = require('../utils/royaltyCalculation');
const { DOMAIN_EVENTS } = require('../events/eventCatalog');

const DEFAULT_PAYMENT_METHOD = 'UPI';
const DIGITAL_FORMATS = ['ebook', 'audiobook'];
const REQUIRED_ADDRESS_FIELDS = ['fullName', 'addressLine1', 'city', 'postalCode', 'country'];
const ADDRESS_FIELDS = [...REQUIRED_ADDRESS_FIELDS, 'addressLine2', 'state', 'phone', 'mobile', 'mobileNumber', 'email', 'customerEmail'];

class OrderPaymentBridgeError extends Error {
  constructor(message, statusCode = 500, details = {}) {
    super(message);
    this.name = this.constructor.name;
    this.statusCode = statusCode;
    this.details = details;
  }
}

class OrderValidationError extends OrderPaymentBridgeError {
  constructor(message, details = {}) {
    super(message, 400, details);
  }
}

class OrderNotFoundError extends OrderPaymentBridgeError {
  constructor(message = 'Order not found', details = {}) {
    super(message, 404, details);
  }
}

class OrderAuthorizationError extends OrderPaymentBridgeError {
  constructor(message = 'Not authorized to update this order', details = {}) {
    super(message, 403, details);
  }
}

const normalizeId = (value) => (value && value.toString ? value.toString() : String(value));
const normalizeOptionalString = (value) => {
  if (value === undefined || value === null) return undefined;
  const trimmed = String(value).trim();
  return trimmed || undefined;
};

const normalizeShippingAddress = (shippingAddress = {}) => {
  if (!shippingAddress || typeof shippingAddress !== 'object' || Array.isArray(shippingAddress)
    || REQUIRED_ADDRESS_FIELDS.some(field => typeof shippingAddress[field] !== 'string' || !shippingAddress[field].trim())
    || ADDRESS_FIELDS.some(field => shippingAddress[field] != null
      && (typeof shippingAddress[field] !== 'string' || shippingAddress[field].length > 300))) {
    throw new OrderValidationError('A valid shipping address is required');
  }
  const phone = normalizeOptionalString(
    shippingAddress.phone || shippingAddress.mobile || shippingAddress.mobileNumber
  );
  const email = normalizeOptionalString(
    shippingAddress.email || shippingAddress.customerEmail
  );

  return {
    ...Object.fromEntries(ADDRESS_FIELDS.filter(field => shippingAddress[field] != null).map(field => [field, shippingAddress[field]])),
    ...(phone && { phone }),
    ...(email && { email }),
    ...(normalizeOptionalString(shippingAddress.mobile) && { mobile: normalizeOptionalString(shippingAddress.mobile) }),
    ...(normalizeOptionalString(shippingAddress.mobileNumber) && { mobileNumber: normalizeOptionalString(shippingAddress.mobileNumber) })
  };
};

const normalizeCheckoutItems = (items) => {
  if (!Array.isArray(items) || !items.length || items.length > 100) throw new OrderValidationError('Provide between 1 and 100 order items');
  const seen = new Set();
  return items.map(item => {
    const ref = item?.bookId ?? item?.book;
    const quantity = item?.quantity;
    if (!mongoose.isObjectIdOrHexString(ref) || !Number.isSafeInteger(quantity) || quantity < 1 || quantity > 1000) {
      throw new OrderValidationError('Each item requires a valid book ID and a positive integer quantity up to 1000');
    }
    const bookId = String(ref).toLowerCase();
    if (seen.has(bookId)) throw new OrderValidationError('Submit each book once with its total quantity');
    seen.add(bookId);
    return { bookId, quantity };
  });
};

const checkoutConflict = (message, code) => Object.assign(new OrderPaymentBridgeError(message, 409), { code });

const normalizeOrderContact = ({ customerEmail, email, customerPhone, phone, shippingAddress = {} } = {}) => {
  const resolvedEmail = normalizeOptionalString(customerEmail || email || shippingAddress.customerEmail || shippingAddress.email);
  const resolvedPhone = normalizeOptionalString(customerPhone || phone || shippingAddress.phone || shippingAddress.mobile || shippingAddress.mobileNumber);
  return {
    customerEmail: resolvedEmail,
    customerPhone: resolvedPhone
  };
};

class OrderPaymentBridgeService {
  constructor({
    orderModel = Order,
    bookModel = Book,
    paymentEngine = paymentService,
    inventoryEngine = inventoryService
  } = {}) {
    this.Order = orderModel;
    this.Book = bookModel;
    this.paymentService = paymentEngine;
    this.inventoryService = inventoryEngine;
  }

  async createOrderWithPaymentIntent({ user, items, shippingAddress, paymentMethod, customerEmail, email, customerPhone, phone }, options = {}) {
    items = normalizeCheckoutItems(items);
    shippingAddress = normalizeShippingAddress(shippingAddress);
    if ([customerEmail, email, customerPhone, phone].some(value => value != null && typeof value !== 'string')) {
      throw new OrderValidationError('Invalid order contact details');
    }
    const contact = normalizeOrderContact({ customerEmail, email, customerPhone, phone, shippingAddress });
    paymentMethod = paymentMethod || DEFAULT_PAYMENT_METHOD;
    if (paymentMethod !== DEFAULT_PAYMENT_METHOD) throw new OrderValidationError('Checkout requires UPI');
    if ((contact.customerEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact.customerEmail))
      || contact.customerEmail?.length > 254 || contact.customerPhone?.length > 40) throw new OrderValidationError('Invalid order contact details');
    const { requestKey } = options;
    let requestHash;
    if (requestKey !== undefined) {
      if (typeof requestKey !== 'string' || !/^[A-Za-z0-9._:-]{1,128}$/.test(requestKey)) {
        throw new OrderValidationError('Invalid Idempotency-Key');
      }
      requestHash = crypto.createHash('sha256').update(JSON.stringify({ items, shippingAddress, paymentMethod, contact })).digest('hex');
      await this.Order.init();
      const existing = await this.findCheckoutReplay(user._id, requestKey, requestHash, options.session);
      if (existing) return existing;
    }

    const session = options.session || await mongoose.startSession();
    const ownsSession = !options.session;

    try {
      if (ownsSession) session.startTransaction();

      const orderTotals = await this.buildOrderItems(items, session);
      const orderNumber = this.generateOrderNumber();
      const order = new this.Order({
        orderNumber,
        user: user._id,
        ...contact,
        items: orderTotals.orderItems,
        shippingAddress,
        ...(requestKey && { checkoutKey: requestKey, checkoutHash: requestHash }),
        subtotal: orderTotals.subtotal,
        tax: orderTotals.tax,
        shippingPrice: orderTotals.shippingPrice,
        totalPrice: orderTotals.totalPrice,
        paymentMethod,
        status: 'PENDING'
      });

      const createdOrder = await order.save({ session });
      const intent = await this.paymentService.createPaymentIntent({
        order: createdOrder._id,
        purpose: 'ORDER_PURCHASE',
        subjectType: 'ORDER',
        subjectId: createdOrder._id,
        user: user._id,
        amount: createdOrder.totalPrice,
        currency: 'INR',
        paymentMethod: createdOrder.paymentMethod || DEFAULT_PAYMENT_METHOD,
        provider: 'manual_upi'
      }, {
        session,
        orderAmount: createdOrder.totalPrice,
        orderStatus: createdOrder.status,
        actor: { userId: user._id },
        actorType: 'CUSTOMER',
        reason: 'Order checkout payment intent created'
      });

      await this.inventoryService.reserveOrderItems({
        order: createdOrder,
        payment: intent,
        items: createdOrder.items
      }, {
        session,
        actor: { userId: user._id },
        actorType: 'CUSTOMER',
        expiresAt: intent.expiresAt,
        reason: 'Inventory reserved for order checkout'
      });

      const qr = await this.paymentService.generateQRCode(intent._id, {
        session,
        orderId: createdOrder._id,
        userId: user._id,
        amount: createdOrder.totalPrice,
        orderReference: createdOrder.orderNumber,
        transactionNote: `Order ${createdOrder.orderNumber}`,
        actor: { userId: user._id },
        actorType: 'CUSTOMER'
      });

      createdOrder.payment = intent._id;
      createdOrder.paymentMethod = intent.paymentMethod || createdOrder.paymentMethod || DEFAULT_PAYMENT_METHOD;
      await createdOrder.save({ session });
      await this.publishOrderEvent(DOMAIN_EVENTS.ORDER_CREATED, createdOrder, {
        session,
        user,
        payment: intent
      });

      if (ownsSession) {
        await session.commitTransaction();
        await eventBus.flushSession(session);
      }

      return {
        order: createdOrder,
        payment: this.toLegacyPaymentResponse(qr, createdOrder.totalPrice)
      };
    } catch (error) {
      if (ownsSession) {
        if (session.inTransaction()) await session.abortTransaction();
        eventBus.discardSession(session);
        if (requestKey && (error.code === 11000 || error.code === 112 || error.hasErrorLabel?.('UnknownTransactionCommitResult'))) {
          const existing = await this.findCheckoutReplay(user._id, requestKey, requestHash);
          if (existing) return existing;
          throw checkoutConflict('Checkout is being processed. Retry with the same key.', 'CHECKOUT_RETRY_REQUIRED');
        }
      }
      throw error;
    } finally {
      if (ownsSession) session.endSession();
    }
  }

  async findCheckoutReplay(userId, key, hash, session) {
    const order = await this.Order.findOne({ user: userId, checkoutKey: key }).select('+checkoutHash').session(session || null);
    if (!order) return null;
    if (order.checkoutHash !== hash) throw checkoutConflict('Idempotency-Key was already used for another checkout', 'CHECKOUT_IDEMPOTENCY_CONFLICT');
    const payment = await this.paymentService.getPayment(order.payment, { session, lean: true, includeSensitive: true });
    const qr = order.status === 'PENDING' && !order.isPaid && new Date(payment.qrExpiresAt) > new Date()
      ? { upiUri: payment.qrPayload, qrCodeDataUrl: payment.qrCodeDataUrl } : {};
    return { order, payment: this.toLegacyPaymentResponse(qr, order.totalPrice) };
  }

  async submitOrderUTR(orderId, utr, user, options = {}) {
    if (!utr) {
      throw new OrderValidationError('UTR (Transaction ID) is required');
    }

    const session = options.session || await mongoose.startSession();
    const ownsSession = !options.session;

    try {
      if (ownsSession) session.startTransaction();

      const order = await this.Order.findById(orderId).session(session);
      if (!order) {
        throw new OrderNotFoundError();
      }

      if (normalizeId(order.user) !== normalizeId(user._id)) {
        throw new OrderAuthorizationError();
      }

      const payment = await this.resolveOrderPayment(order, session);
      const updatedPayment = await this.paymentService.submitUTR(payment._id, utr, {
        userId: user._id,
        orderId: order._id
      }, {
        session,
        actorType: 'CUSTOMER',
        reason: 'Manual UTR submitted from order API'
      });

      await this.synchronizeOrderPaymentFields(order, updatedPayment, {
        session,
        addTrackingUpdate: {
          status: 'Payment Submitted',
          description: `UTR ${updatedPayment.utr} submitted. Waiting for admin verification.`
        }
      });

      if (ownsSession) {
        await session.commitTransaction();
        await eventBus.flushSession(session);
      }

      return order;
    } catch (error) {
      if (ownsSession) {
        await session.abortTransaction();
        eventBus.discardSession(session);
      }
      throw error;
    } finally {
      if (ownsSession) session.endSession();
    }
  }

  async verifyOrderPayment(orderId, verifier, options = {}) {
    const session = options.session || await mongoose.startSession();
    const ownsSession = !options.session;

    try {
      if (ownsSession) session.startTransaction();

      const order = await this.Order.findById(orderId).session(session);
      if (!order) {
        throw new OrderNotFoundError();
      }

      const payment = await this.resolveOrderPayment(order, session);
      if (order.status === 'CANCELLED') throw checkoutConflict('A cancelled order cannot be paid', 'ORDER_CANCELLED');
      if (order.isPaid && ['PAYMENT_VERIFIED', 'VERIFIED'].includes(payment.status)) {
        if (ownsSession) await session.commitTransaction();
        return order;
      }
      const verifiedPayment = await this.paymentService.verifyPayment(payment._id, {
        userId: verifier.userId || verifier._id
      }, {
        session,
        actorType: options.actorType || 'ADMIN',
        reason: options.reason || 'Manual payment verified for order'
      });
      await this.inventoryService.deductByPayment(verifiedPayment._id, {
        session,
        actor: { userId: verifier.userId || verifier._id },
        actorType: options.actorType || 'ADMIN',
        reason: 'Inventory deducted after payment verification'
      });

      await this.synchronizeOrderPaymentFields(order, verifiedPayment, {
        session,
        addTrackingUpdate: options.addTrackingUpdate
      });
      await this.grantPurchasedEditions(order, session);

      if (ownsSession) {
        await session.commitTransaction();
        await eventBus.flushSession(session);
      }

      return order;
    } catch (error) {
      if (ownsSession) {
        await session.abortTransaction();
        eventBus.discardSession(session);
      }
      throw error;
    } finally {
      if (ownsSession) session.endSession();
    }
  }

  async grantPurchasedEditions(order, session) {
    const legacyBookIds = order.items.filter(item => !item.format).map(item => item.book);
    const legacyDigitalBooks = legacyBookIds.length
      ? await this.Book.find({ _id: { $in: legacyBookIds }, format: { $in: DIGITAL_FORMATS } }).select('_id').session(session).lean()
      : [];
    const bookIds = [
      ...order.items.filter(item => DIGITAL_FORMATS.includes(item.format)).map(item => item.book),
      ...legacyDigitalBooks.map(book => book._id)
    ];
    if (bookIds.length) {
      const result = await User.updateOne({ _id: order.user }, { $addToSet: { library: { $each: bookIds } } }, { session });
      if (!result.matchedCount) throw new OrderNotFoundError('Order owner not found');
    }
  }

  async releaseOrderInventory(orderId, actor = {}, options = {}) {
    const session = options.session || await mongoose.startSession();
    const ownsSession = !options.session;

    try {
      if (ownsSession) session.startTransaction();

      const order = await this.Order.findById(orderId).session(session);
      if (!order) {
        throw new OrderNotFoundError();
      }

      if (options.cancelPayment !== false) {
        try {
          const payment = await this.resolveOrderPayment(order, session);
          if (['INTENT_CREATED', 'QR_PENDING', 'QR_GENERATED', 'PAYMENT_PENDING', 'PENDING'].includes(payment.status)) {
            await this.paymentService.cancelPayment(payment._id, actor, {
              session,
              actorType: options.actorType || 'SYSTEM',
              reason: options.reason || 'Payment cancelled with order'
            });
          }
        } catch (error) {
          if (error instanceof OrderValidationError) {
            // Legacy orders may not have a Payment record yet.
          } else {
            throw error;
          }
        }
      }

      await this.inventoryService.releaseByOrder(order._id, {
        session,
        actor,
        actorType: options.actorType || 'SYSTEM',
        reason: options.reason || 'Inventory reservation released for order'
      });
      await this.publishOrderEvent(DOMAIN_EVENTS.ORDER_CANCELLED, order, {
        session,
        user: actor
      });

      if (ownsSession) {
        await session.commitTransaction();
        await eventBus.flushSession(session);
      }

      return order;
    } catch (error) {
      if (ownsSession) {
        await session.abortTransaction();
        eventBus.discardSession(session);
      }
      throw error;
    } finally {
      if (ownsSession) session.endSession();
    }
  }

  async rejectOrderPayment(orderId, rejector, options = {}) {
    const session = options.session || await mongoose.startSession();
    const ownsSession = !options.session;

    try {
      if (ownsSession) session.startTransaction();

      const order = await this.Order.findById(orderId).session(session);
      if (!order) {
        throw new OrderNotFoundError();
      }

      const payment = await this.resolveOrderPayment(order, session);
      const rejectedPayment = await this.paymentService.rejectPayment(payment._id, {
        userId: rejector.userId || rejector._id
      }, {
        session,
        actorType: options.actorType || 'ADMIN',
        reason: options.reason || 'Manual payment rejected for order'
      });
      await this.inventoryService.releaseByPayment(rejectedPayment._id, {
        session,
        actor: { userId: rejector.userId || rejector._id },
        actorType: options.actorType || 'ADMIN',
        reason: 'Inventory reservation released after payment rejection'
      });
      await this.synchronizeOrderPaymentFields(order, rejectedPayment, { session });

      if (ownsSession) {
        await session.commitTransaction();
        await eventBus.flushSession(session);
      }

      return order;
    } catch (error) {
      if (ownsSession) {
        await session.abortTransaction();
        eventBus.discardSession(session);
      }
      throw error;
    } finally {
      if (ownsSession) session.endSession();
    }
  }

  async synchronizeOrderPaymentFields(order, payment, options = {}) {
    order.payment = payment._id;
    order.paymentMethod = payment.paymentMethod || order.paymentMethod || DEFAULT_PAYMENT_METHOD;
    order.utr = payment.utr || order.utr;

    if (payment.status === 'PAYMENT_VERIFIED' || payment.status === 'VERIFIED') {
      order.isPaid = true;
      order.paidAt = payment.verifiedAt || order.paidAt || new Date();
      if (order.status === 'PENDING') order.status = 'PROCESSING';
    } else {
      order.isPaid = false;
    }

    if (options.addTrackingUpdate) {
      order.trackingUpdates.push(options.addTrackingUpdate);
    }

    await order.save({ session: options.session });
    return order;
  }

  async resolveOrderPayment(order, session) {
    let payment = null;
    if (order.payment) {
      payment = await this.paymentService.getPayment(order.payment, { session, lean: true });
    } else {
      payment = await this.paymentService.findActivePayment(order._id, { session });
    }

    if (!payment) {
      throw new OrderValidationError('Payment intent not found for order', { orderId: normalizeId(order._id) });
    }

    if (payment.purpose && payment.purpose !== 'ORDER_PURCHASE') {
      throw new OrderValidationError('Payment is not an order purchase payment', { paymentId: normalizeId(payment._id), purpose: payment.purpose });
    }

    return payment;
  }

  async buildOrderItems(items, session) {
    let subtotalPaise = 0;
    const orderItems = [];
    const books = await this.Book.find({ _id: { $in: items.map(item => item.bookId) }, status: 'published' }).session(session);
    const byId = new Map(books.map(book => [String(book._id), book]));

    for (const item of items) {
      const bookId = item.bookId || item.book;
      const book = byId.get(String(bookId));

      if (!book) {
        throw new OrderNotFoundError(`Book not found: ${bookId}`, { bookId });
      }

      const availableStock = book.stock - (book.reservedStock || 0);

      if (availableStock < item.quantity) {
        throw new OrderValidationError(`Insufficient stock for book: ${book.title}`, { bookId });
      }

      const unitPaise = Math.round(book.mrp * 100);
      const unitPrice = unitPaise / 100;
      subtotalPaise += unitPaise * item.quantity;
      if (!Number.isSafeInteger(subtotalPaise) || unitPaise < 0) throw new OrderValidationError('Unsupported order amount');

      const royaltyPerCopy = royaltyPerCopyFromBook(book);
      orderItems.push({
        book: book._id,
        format: book.format,
        quantity: item.quantity,
        price: unitPrice,
        author: book.author || null,
        ...(royaltyPerCopy !== null
          ? {
            royaltyPerCopySnapshot: royaltyPerCopy,
            printingCostSnapshot: Number(book.printingCost || 0),
            platformChargesSnapshot: Number(book.platformCharges || 0),
            deliveryChargesSnapshot: Number(book.deliveryCharges || 0)
          }
          : { royaltyPercentage: typeof book.royaltyPercentage === 'number' ? book.royaltyPercentage : 0 })
      });

    }

    const tax = 0;
    const shippingPrice = 0;
    const subtotal = subtotalPaise / 100;

    return {
      orderItems,
      subtotal,
      tax,
      shippingPrice,
      totalPrice: subtotal + tax + shippingPrice
    };
  }

  toLegacyPaymentResponse(qr, amount) {
    return {
      upiUrl: qr.upiUri,
      qrCodeDataUrl: qr.qrCodeDataUrl || qr.qrImage,
      amount
    };
  }

  generateOrderNumber() {
    return `HM-${crypto.randomUUID().split('-')[0].toUpperCase()}`;
  }

  async publishOrderEvent(eventName, order, options = {}) {
    return eventBus.publish(eventName, {
      orderId: normalizeId(order._id),
      orderNumber: order.orderNumber,
      userId: normalizeId(order.user),
      paymentId: order.payment ? normalizeId(order.payment) : options.payment && normalizeId(options.payment._id),
      totalPrice: order.totalPrice,
      status: order.status
    }, {
      session: options.session,
      correlationId: options.correlationId,
      idempotencyKey: `${eventName}:${normalizeId(order._id)}`
    });
  }
}

module.exports = new OrderPaymentBridgeService();
module.exports.OrderPaymentBridgeService = OrderPaymentBridgeService;
module.exports.OrderPaymentBridgeError = OrderPaymentBridgeError;
module.exports.OrderValidationError = OrderValidationError;
module.exports.OrderNotFoundError = OrderNotFoundError;
module.exports.OrderAuthorizationError = OrderAuthorizationError;
