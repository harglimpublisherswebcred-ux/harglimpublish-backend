const logger = require('../utils/logger');
const orderPaymentBridgeService = require('../services/orderPaymentBridgeService');
const orderService = require('../services/orderService');
const { serializeOrderForActor } = require('../utils/customerOrder');

// @desc    Create new order and return UPI QR code (Uses MongoDB Transactions)
// @route   POST /api/orders
// @access  Private
const createOrder = async (req, res) => {
  try {
    const { items, shippingAddress, paymentMethod, customerEmail, email, customerPhone, phone } = req.body;

    const { order: createdOrder, payment } = await orderPaymentBridgeService.createOrderWithPaymentIntent({
      user: req.user,
      items,
      shippingAddress,
      paymentMethod,
      customerEmail,
      email,
      customerPhone,
      phone
    }, { requestKey: req.get?.('Idempotency-Key') });

    logger.info(`Order created successfully: ${createdOrder.orderNumber}`);
    

    res.status(201).json({
      success: true,
      data: {
        order: serializeOrderForActor(createdOrder, req.user),
        payment
      }
    });
  } catch (error) {
    logger.error('order.checkout_failed', { name: error.name, requestId: req.id });
    res.status(error.statusCode || 500).json({ success: false, ...(error.code && typeof error.code === 'string' && { error: error.code }),
      message: error.statusCode ? error.message : 'Could not create order' });
  }
};

// @desc    Get order detail
// @route   GET /api/orders/:id
// @access  Private
const getOrder = async (req, res) => {
  try {
    const order = await orderService.loadAuthorizedOrder(req.params.id, req.user);
    res.json({ success: true, data: serializeOrderForActor(order, req.user) });
  } catch (error) {
    res.status(error.statusCode || 500).json({ success: false, message: error.statusCode ? error.message : 'Could not load order' });
  }
};
// @desc    Track Order
// @route   GET /api/orders/track/:orderNumber
// @access  Order owner or admin
const trackOrder = async (req, res) => {
  try {
    const data = await orderService.trackOrder(req.params.orderNumber, req.user);
    res.json({ success: true, data: serializeOrderForActor(data, req.user) });
  } catch (error) {
    res.status(error.statusCode || 500).json({ success: false, message: error.statusCode ? error.message : 'Could not load tracking' });
  }
};

// @desc    Verify Payment (Submit UTR)
// @route   PUT /api/orders/:id/verify-payment
// @access  Private
const verifyPayment = async (req, res) => {
  try {
    const { utr } = req.body;
    
    if (!utr) {
      return res.status(400).json({ success: false, message: 'UTR (Transaction ID) is required' });
    }

    const order = await orderPaymentBridgeService.submitOrderUTR(req.params.id, utr, req.user);

    res.json({
      success: true,
      data: serializeOrderForActor(order, req.user)
    });
  } catch (error) {
    res.status(error.statusCode || 500).json({ success: false, message: error.message });
  }
};

// @desc    Cancel Order
// @route   DELETE /api/orders/:id
// @access  Private
const cancelOrder = async (req, res) => {
  try {
    const order = await orderService.cancelOrder(req.params.id, req.user);
    res.json({ success: true, data: serializeOrderForActor(order, req.user) });
  } catch (error) {
    res.status(error.statusCode || 500).json({ success: false, message: error.message });
  }
};

module.exports = {
  createOrder,
  getOrder,
  trackOrder,
  verifyPayment,
  cancelOrder
};


