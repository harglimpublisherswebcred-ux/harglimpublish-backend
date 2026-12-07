jest.mock('../src/utils/logger', () => ({
  info: jest.fn(),
  warn: jest.fn(),
  error: jest.fn()
}));

jest.mock('../src/utils/emailService', () => ({
  sendOrderConfirmation: jest.fn()
}));

const mongoose = require('mongoose');
const { MongoMemoryReplSet } = require('mongodb-memory-server');
const { createOrder, verifyPayment, cancelOrder } = require('../src/controllers/orderController');
const orderPaymentBridgeService = require('../src/services/orderPaymentBridgeService');
const orderService = require('../src/services/orderService');
const Order = require('../src/models/Order');
const Book = require('../src/models/Book');
const User = require('../src/models/User');
const userService = require('../src/services/userService');
const Payment = require('../src/models/Payment');
const PaymentLedger = require('../src/models/PaymentLedger');
const InventoryReservation = require('../src/models/InventoryReservation');
const InventoryLedger = require('../src/models/InventoryLedger');
const Shipment = require('../src/models/Shipment');

jest.setTimeout(600000);
process.env.MONGOMS_DOWNLOAD_DIR = 'node_modules/.cache/mongodb-binaries';

describe('Order payment bridge integration', () => {
  let replSet;
  let user;
  let book;

  const shippingAddress = {
    fullName: 'Reader One',
    addressLine1: '123 Main Street',
    city: 'Bengaluru',
    postalCode: '560001',
    country: 'India',
    email: 'delivery@example.com',
    phone: '9876543210'
  };

  const createMockResponse = () => {
    const res = {};
    res.status = jest.fn().mockReturnValue(res);
    res.json = jest.fn().mockReturnValue(res);
    return res;
  };

  beforeAll(async () => {
    process.env.MERCHANT_UPI_ID = 'merchant@upi';
    process.env.MERCHANT_NAME = 'Harglim Publishers';
    replSet = await MongoMemoryReplSet.create({
      replSet: { count: 1 },
      instanceOpts: [{ launchTimeout: 60000 }]
    });
    await mongoose.connect(replSet.getUri());
    await Order.syncIndexes();
    await Book.syncIndexes();
    await Payment.syncIndexes();
    await PaymentLedger.syncIndexes();
    await InventoryReservation.syncIndexes();
    await InventoryLedger.syncIndexes();
    await Shipment.syncIndexes();
  });

  afterAll(async () => {
    await mongoose.disconnect();
    if (replSet) {
      await replSet.stop();
    }
  });

  beforeEach(async () => {
    user = {
      _id: new mongoose.Types.ObjectId(),
      name: 'Reader One',
      email: 'reader@example.com'
    };
    jest.clearAllMocks();
    process.env.MERCHANT_UPI_ID = 'merchant@upi';
    process.env.MERCHANT_NAME = 'Harglim Publishers';
    await Order.deleteMany({});
    await Book.deleteMany({});
    await Payment.deleteMany({});
    await PaymentLedger.collection.deleteMany({});
    await InventoryReservation.deleteMany({});
    await InventoryLedger.collection.deleteMany({});
    await Shipment.deleteMany({});
    book = await Book.create({
      title: 'Production Book',
      slug: 'production-book',
      description: 'A production-ready test book',
      status: 'published',
      author: new mongoose.Types.ObjectId(),
      category: new mongoose.Types.ObjectId(),
      price: 200,
      stock: 5
    });
  });

  it('preserves order creation response compatibility while creating payment intent and QR', async () => {
    const req = {
      user,
      body: {
        items: [{ bookId: book._id, quantity: 2 }],
        shippingAddress,
        customerEmail: 'Buyer@Example.com',
        customerPhone: '9876543210',
        paymentMethod: 'UPI'
      }
    };
    const res = createMockResponse();

    await createOrder(req, res);

    expect(res.status).toHaveBeenCalledWith(201);
    const body = res.json.mock.calls[0][0];
    expect(body.success).toBe(true);
    expect(body.data.order.orderNumber).toMatch(/^HM-/);
    expect(body.data.order.paymentMethod).toBe('UPI');
    expect(body.data.order.isPaid).toBe(false);
    expect(body.data.payment).toEqual(expect.objectContaining({
      upiUrl: expect.stringContaining('upi://pay?'),
      qrCodeDataUrl: expect.stringMatching(/^data:image\/png;base64,/),
      amount: 400
    }));

    const payment = await Payment.findOne({ order: body.data.order._id }).lean();
    const ledgerEvents = await PaymentLedger.find({ paymentId: payment._id }).sort({ createdAt: 1 }).lean();
    const updatedBook = await Book.findById(book._id).lean();

    expect(payment).toBeTruthy();
    expect(String(body.data.order.payment)).toBe(String(payment._id));
    expect(body.data.order.items[0].price).toBe(200);
    expect(body.data.order.subtotal).toBe(400);
    expect(body.data.order.customerEmail).toBe('Buyer@Example.com');
    expect(body.data.order.customerPhone).toBe('9876543210');
    expect(body.data.order.shippingAddress.email).toBe('delivery@example.com');
    expect(body.data.order.shippingAddress.phone).toBe('9876543210');
    expect(body.data.order.tax).toBe(0);
    expect(body.data.order.shippingPrice).toBe(0);
    expect(body.data.order.totalPrice).toBe(400);
    expect(payment.amount).toBe(400);
    expect(payment.status).toBe('QR_GENERATED');
    const reservation = await InventoryReservation.findOne({ order: body.data.order._id }).lean();
    expect(updatedBook.stock).toBe(5);
    expect(updatedBook.reservedStock).toBe(2);
    expect(reservation.status).toBe('RESERVED');
    expect(ledgerEvents.map((entry) => entry.eventType)).toEqual(['INTENT_CREATED', 'QR_GENERATED']);
  });

  it('snapshots charge-based royalty per copy from canonical MRP', async () => {
    book.mrp = 500;
    book.price = 500;
    book.royaltyPercentage = 99;
    book.printingCost = 120;
    book.platformCharges = 30;
    book.deliveryCharges = 50;
    await book.save();

    const res = createMockResponse();
    await createOrder({ user, body: { items: [{ bookId: book._id, quantity: 2 }], shippingAddress, paymentMethod: 'UPI' } }, res);
    expect(res.status).toHaveBeenCalledWith(201);
    const checkout = res.json.mock.calls[0][0].data;
    const persisted = await Order.findById(checkout.order._id).lean();

    expect(persisted.items[0].royaltyPerCopySnapshot).toBe(300);
    expect(persisted.items[0].printingCostSnapshot).toBe(120);
    expect(persisted.items[0].platformChargesSnapshot).toBe(30);
    expect(persisted.items[0].deliveryChargesSnapshot).toBe(50);
    expect(persisted.items[0].royaltyPercentage).toBeUndefined();

    const item = checkout.order.items[0];
    expect(item).toMatchObject({ quantity: 2, price: 500 });
    for (const field of ['royaltyPerCopySnapshot', 'printingCostSnapshot', 'platformChargesSnapshot', 'deliveryChargesSnapshot']) {
      expect(item).not.toHaveProperty(field);
    }
  });

  it('submits UTR through existing endpoint and syncs legacy order fields', async () => {
    const checkout = await orderPaymentBridgeService.createOrderWithPaymentIntent({
      user,
      items: [{ bookId: book._id, quantity: 1 }],
      shippingAddress,
      paymentMethod: 'UPI'
    });
    const req = {
      user,
      params: { id: checkout.order._id },
      body: { utr: 'utr123456789' }
    };
    const res = createMockResponse();

    await verifyPayment(req, res);

    const body = res.json.mock.calls[0][0];
    const payment = await Payment.findById(checkout.order.payment).lean();

    expect(res.status).not.toHaveBeenCalled();
    expect(body.success).toBe(true);
    expect(body.data.utr).toBe('UTR123456789');
    expect(body.data.isPaid).toBe(false);
    expect(body.data.paymentMethod).toBe('UPI');
    expect(body.data.status).toBe('PENDING');
    expect(body.data.trackingUpdates[0].status).toBe('Payment Submitted');
    expect(payment.status).toBe('VERIFICATION_PENDING');
    expect(payment.utr).toBe('UTR123456789');
  });

  it('uses MRP as canonical checkout price without adding shipping charges', async () => {
    book.mrp = 600;
    book.price = 600;
    await book.save();

    const checkout = await orderPaymentBridgeService.createOrderWithPaymentIntent({
      user,
      items: [{ bookId: book._id, quantity: 1 }],
      shippingAddress,
      paymentMethod: 'UPI'
    });
    const payment = await Payment.findById(checkout.order.payment).lean();

    expect(checkout.order.items[0].price).toBe(600);
    expect(checkout.order.subtotal).toBe(600);
    expect(checkout.order.tax).toBe(0);
    expect(checkout.order.shippingPrice).toBe(0);
    expect(checkout.order.totalPrice).toBe(600);
    expect(payment.amount).toBe(600);
  });

  it('does not add shipping charges at or below the previous threshold', async () => {
    book.mrp = 250;
    book.price = 250;
    await book.save();

    const atThreshold = await orderPaymentBridgeService.createOrderWithPaymentIntent({
      user,
      items: [{ bookId: book._id, quantity: 2 }],
      shippingAddress,
      paymentMethod: 'UPI'
    });

    expect(atThreshold.order.subtotal).toBe(500);
    expect(atThreshold.order.tax).toBe(0);
    expect(atThreshold.order.shippingPrice).toBe(0);
    expect(atThreshold.order.totalPrice).toBe(500);

    await Order.deleteMany({});
    await Payment.deleteMany({});
    await PaymentLedger.collection.deleteMany({});
    await InventoryReservation.deleteMany({});
    await InventoryLedger.collection.deleteMany({});
    book.reservedStock = 0;
    await book.save();

    const belowThreshold = await orderPaymentBridgeService.createOrderWithPaymentIntent({
      user,
      items: [{ bookId: book._id, quantity: 1 }],
      shippingAddress,
      paymentMethod: 'UPI'
    });

    expect(belowThreshold.order.subtotal).toBe(250);
    expect(belowThreshold.order.tax).toBe(0);
    expect(belowThreshold.order.shippingPrice).toBe(0);
    expect(belowThreshold.order.totalPrice).toBe(250);
  });

  it('returns contact and courier details only in authorized order tracking', async () => {
    const order = await Order.create({
      orderNumber: 'HM-TRACK-1',
      user: user._id,
      customerEmail: 'gift@example.com',
      customerPhone: '9000000000',
      items: [{ book: book._id, quantity: 1, price: 200 }],
      shippingAddress: {
        fullName: 'Gift Receiver',
        addressLine1: 'Track Street',
        city: 'Bengaluru',
        postalCode: '560001',
        country: 'India',
        phone: '9000000000',
        email: 'gift@example.com'
      },
      subtotal: 200,
      tax: 0,
      shippingPrice: 0,
      totalPrice: 200,
      isPaid: true
    });

    await Shipment.create({
      shipmentNumber: 'SHP-TRACK-1',
      order: order._id,
      payment: new mongoose.Types.ObjectId(),
      invoice: new mongoose.Types.ObjectId(),
      customer: user._id,
      shippingAddress: order.shippingAddress,
      courier: { provider: 'manual', serviceName: 'India Post' },
      trackingNumber: 'CP123456789IN',
      trackingUrl: 'https://www.indiapost.gov.in/_layouts/15/dop.portal.tracking/trackconsignment.aspx',
      status: 'IN_TRANSIT',
      trackingHistory: [{ status: 'IN_TRANSIT', description: 'Dispatched', timestamp: new Date() }]
    });

    await expect(orderService.loadAuthorizedOrder('invalid-order-id', user)).rejects.toMatchObject({ statusCode: 400 });
    await expect(orderService.trackOrder('x'.repeat(101), user)).rejects.toMatchObject({ statusCode: 400 });
    await expect(orderService.trackOrder(order.orderNumber, { _id: new mongoose.Types.ObjectId(), role: 'reader' })).rejects.toMatchObject({ statusCode: 404 });
    const tracking = await orderService.trackOrder(order.orderNumber, user);

    expect(tracking.customerEmail).toBe('gift@example.com');
    expect(tracking.customerPhone).toBe('9000000000');
    expect(tracking.courierName).toBe('India Post');
    expect(tracking.trackingNumber).toBe('CP123456789IN');
    expect(tracking.trackingUrl).toContain('indiapost.gov.in');
    expect(tracking.shipmentStatus).toBe('IN_TRANSIT');
  });

  it('synchronizes paid compatibility fields after internal payment verification', async () => {
    const checkout = await orderPaymentBridgeService.createOrderWithPaymentIntent({
      user,
      items: [{ bookId: book._id, quantity: 1 }],
      shippingAddress,
      paymentMethod: 'UPI'
    });
    await orderPaymentBridgeService.submitOrderUTR(checkout.order._id, 'UTR123456789', user);

    const syncedOrder = await orderPaymentBridgeService.verifyOrderPayment(checkout.order._id, {
      userId: new mongoose.Types.ObjectId()
    }, {
      reason: 'Bank statement matched'
    });
    const payment = await Payment.findById(syncedOrder.payment).lean();

    expect(payment.status).toBe('PAYMENT_VERIFIED');
    expect(syncedOrder.isPaid).toBe(true);
    expect(syncedOrder.paidAt).toBeDefined();
    expect(syncedOrder.utr).toBe('UTR123456789');
    expect(syncedOrder.paymentMethod).toBe('UPI');
    expect(syncedOrder.status).toBe('PROCESSING');
    const repeated = await orderPaymentBridgeService.verifyOrderPayment(checkout.order._id, { userId: new mongoose.Types.ObjectId() });
    expect(repeated._id).toEqual(syncedOrder._id);
    const updatedBook = await Book.findById(book._id).lean();
    const reservation = await InventoryReservation.findOne({ order: syncedOrder._id }).lean();
    expect(updatedBook.stock).toBe(4);
    expect(updatedBook.reservedStock).toBe(0);
    expect(reservation.status).toBe('DEDUCTED');
  });

  it('replays one keyed checkout and rejects a changed payload and invalid quantities', async () => {
    const checkout = { user, items: [{ bookId: book._id, quantity: 1 }], shippingAddress: { ...shippingAddress, state: 'Karnataka' } };
    const opts = { requestKey: 'checkout-integration' };
    const first = await orderPaymentBridgeService.createOrderWithPaymentIntent(checkout, opts);
    const replay = await orderPaymentBridgeService.createOrderWithPaymentIntent(checkout, opts);
    expect(replay.order._id).toEqual(first.order._id);
    expect(replay.order.shippingAddress.state).toBe('Karnataka');
    expect(replay.payment).toEqual(first.payment);
    expect(await Order.countDocuments()).toBe(1);
    expect(await Payment.countDocuments()).toBe(1);
    expect(await InventoryReservation.countDocuments()).toBe(1);
    await expect(orderPaymentBridgeService.createOrderWithPaymentIntent({ ...checkout, items: [{ bookId: book._id, quantity: 2 }] }, opts))
      .rejects.toMatchObject({ statusCode: 409, code: 'CHECKOUT_IDEMPOTENCY_CONFLICT' });
    await expect(orderPaymentBridgeService.createOrderWithPaymentIntent({ ...checkout, items: [{ bookId: book._id, quantity: -1 }] }))
      .rejects.toMatchObject({ statusCode: 400 });
  });

  it('grants one owned digital edition on verification and excludes physical and unpaid items', async () => {
    const buyer = await User.create({ name: 'Digital buyer', email: 'digital-buyer@example.com', role: 'reader' });
    const digital = await Book.create({
      ...book.toObject(), _id: new mongoose.Types.ObjectId(), title: 'Digital edition', slug: 'digital-edition',
      format: 'ebook', isbn: undefined
    });
    const checkout = await orderPaymentBridgeService.createOrderWithPaymentIntent({
      user: buyer, items: [{ bookId: book._id, quantity: 1 }, { bookId: digital._id, quantity: 2 }], shippingAddress
    });
    const ownerId = String(buyer._id);
    const list = () => userService.getLibrary(ownerId, buyer, {});
    expect((await list()).data).toHaveLength(0);
    await orderPaymentBridgeService.submitOrderUTR(checkout.order._id, 'UTR-DIGITAL-001', buyer);
    expect((await list()).data).toHaveLength(0);
    const verifier = { userId: new mongoose.Types.ObjectId() };
    await orderPaymentBridgeService.verifyOrderPayment(checkout.order._id, verifier);
    await orderPaymentBridgeService.verifyOrderPayment(checkout.order._id, verifier);
    expect((await User.findById(buyer._id)).library).toEqual([digital._id]);
    expect((await list()).data.map(item => item._id)).toEqual([digital._id]);
    expect(await Payment.countDocuments({ order: checkout.order._id, status: 'PAYMENT_VERIFIED' })).toBe(1);
  });

  it('rolls back order, payment, ledger, and stock when QR generation fails', async () => {
    process.env.MERCHANT_UPI_ID = 'invalid-upi-id';
    const req = {
      user,
      body: {
        items: [{ bookId: book._id, quantity: 2 }],
        shippingAddress,
        paymentMethod: 'UPI'
      }
    };
    const res = createMockResponse();

    await createOrder(req, res);

    const updatedBook = await Book.findById(book._id).lean();
    expect(res.status).toHaveBeenCalledWith(500);
    expect(await Order.countDocuments()).toBe(0);
    expect(await Payment.countDocuments()).toBe(0);
    expect(await PaymentLedger.countDocuments()).toBe(0);
    expect(await InventoryReservation.countDocuments()).toBe(0);
    expect(await InventoryLedger.countDocuments()).toBe(0);
    expect(updatedBook.stock).toBe(5);
    expect(updatedBook.reservedStock).toBe(0);
  });

  it('preserves authorization behavior for legacy UTR endpoint', async () => {
    const checkout = await orderPaymentBridgeService.createOrderWithPaymentIntent({
      user,
      items: [{ bookId: book._id, quantity: 1 }],
      shippingAddress,
      paymentMethod: 'UPI'
    });
    const req = {
      user: { ...user, _id: new mongoose.Types.ObjectId() },
      params: { id: checkout.order._id },
      body: { utr: 'UTR123456789' }
    };
    const res = createMockResponse();

    await verifyPayment(req, res);

    expect(res.status).toHaveBeenCalledWith(403);
    expect(res.json.mock.calls[0][0]).toEqual({
      success: false,
      message: 'Not authorized to update this order'
    });
  });

  it('releases reserved inventory and cancels active payment when order is cancelled', async () => {
    const checkout = await orderPaymentBridgeService.createOrderWithPaymentIntent({
      user,
      items: [{ bookId: book._id, quantity: 2 }],
      shippingAddress,
      paymentMethod: 'UPI'
    });
    const req = {
      user,
      params: { id: checkout.order._id }
    };
    const res = createMockResponse();

    await cancelOrder(req, res);

    const updatedBook = await Book.findById(book._id).lean();
    const payment = await Payment.findById(checkout.order.payment).lean();
    const reservation = await InventoryReservation.findOne({ order: checkout.order._id }).lean();

    expect(res.json.mock.calls[0][0].success).toBe(true);
    expect(res.json.mock.calls[0][0].data.status).toBe('CANCELLED');
    expect(updatedBook.stock).toBe(5);
    expect(updatedBook.reservedStock).toBe(0);
    expect(payment.status).toBe('PAYMENT_CANCELLED');
    expect(reservation.status).toBe('RELEASED');
  });
});
