const mongoose = require('mongoose');
const orderRepository = require('../repositories/orderRepository');
const orderPaymentBridgeService = require('./orderPaymentBridgeService');
const eventBus = require('../events/eventBus');
const shipmentRepository = require('../repositories/shipmentRepository');

const serviceError = (message, statusCode) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

class OrderService {
  constructor(repository = orderRepository, shipments = shipmentRepository) {
    this.repository = repository;
    this.shipmentRepository = shipments;
  }

  async trackOrder(orderNumber, actor) {
    if (typeof orderNumber !== 'string' || orderNumber.length > 100) throw serviceError('Invalid order number', 400);
    const order = await this.repository.findByOrderNumber(orderNumber);
    if (!order || (actor.role !== 'admin' && String(order.user?._id || order.user) !== String(actor._id))) {
      throw serviceError('Order not found', 404);
    }
    const shipment = await this.shipmentRepository.findByOrder(order._id, { lean: true });
    const courierName = shipment && shipment.courier
      ? (shipment.courier.serviceName || shipment.courier.provider)
      : undefined;
    return {
      orderNumber: order.orderNumber,
      status: order.status,
      paymentStatus: order.isPaid ? 'PAID' : 'PENDING',
      customerEmail: order.customerEmail,
      customerPhone: order.customerPhone || (order.shippingAddress && order.shippingAddress.phone),
      courierName,
      trackingNumber: shipment && shipment.trackingNumber,
      trackingUrl: shipment && shipment.trackingUrl,
      estimatedDelivery: shipment && shipment.estimatedDelivery,
      shipmentStatus: shipment && shipment.status,
      shippingAddress: order.shippingAddress,
      items: order.items,
      trackingUpdates: shipment && shipment.trackingHistory && shipment.trackingHistory.length > 0
        ? shipment.trackingHistory
        : order.trackingUpdates,
      totalPrice: order.totalPrice
    };
  }

  async loadAuthorizedOrder(orderId, user) {
    if (!mongoose.isObjectIdOrHexString(orderId)) throw serviceError('Invalid order ID', 400);
    const order = await this.repository.findById(orderId, { lean: true });
    if (!order) throw serviceError('Order not found', 404);
    if (String(order.user) !== String(user._id) && user.role !== 'admin') {
      throw serviceError('Not authorized', 403);
    }
    return order;
  }

  async cancelOrder(orderId, user) {
    const session = await mongoose.startSession();
    try {
      session.startTransaction();
      const order = await this.repository.findById(orderId, { session });
      if (!order) throw serviceError('Order not found', 404);
      if (order.user.toString() !== user._id.toString() && user.role !== 'admin') {
        throw serviceError('Not authorized', 403);
      }
      if (order.status !== 'PENDING' || order.isPaid) {
        throw serviceError('Can only cancel unpaid pending orders', 400);
      }

      order.status = 'CANCELLED';
      order.trackingUpdates.push({
        status: 'Cancelled',
        description: 'Order cancelled by user'
      });

      await this.repository.save(order, { session });
      await orderPaymentBridgeService.releaseOrderInventory(order._id, {
        userId: user._id
      }, {
        session,
        actorType: user.role === 'admin' ? 'ADMIN' : 'CUSTOMER',
        reason: 'Inventory reservation released after order cancellation'
      });

      await session.commitTransaction();
      await eventBus.flushSession(session);
      return order;
    } catch (error) {
      await session.abortTransaction();
      eventBus.discardSession(session);
      throw error;
    } finally {
      session.endSession();
    }
  }
}

module.exports = new OrderService();
module.exports.OrderService = OrderService;
