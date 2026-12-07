const mongoose = require('mongoose');

const orderSchema = new mongoose.Schema(
  {
    orderNumber: {
      type: String,
      required: true,
      unique: true,
    },
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    customerEmail: {
      type: String,
      trim: true,
    },
    customerPhone: {
      type: String,
      trim: true,
    },
    checkoutKey: { type: String, select: false },
    checkoutHash: { type: String, select: false },
    items: [
      {
        book: {
          type: mongoose.Schema.Types.ObjectId,
          ref: 'Book',
          required: true,
        },
        quantity: { type: Number, required: true },
        price: { type: Number, required: true },
        format: { type: String, enum: ['paperback', 'hardcover', 'ebook', 'audiobook'] },
        author: {
          type: mongoose.Schema.Types.ObjectId,
          ref: 'User'
        },
        royaltyPercentage: {
          type: Number,
          min: 0,
          max: 100
        },
        royaltyPerCopySnapshot: { type: Number, min: 0 },
        printingCostSnapshot: { type: Number, min: 0 },
        platformChargesSnapshot: { type: Number, min: 0 },
        deliveryChargesSnapshot: { type: Number, min: 0 }
      },
    ],
    shippingAddress: {
      fullName: { type: String, required: true },
      addressLine1: { type: String, required: true },
      addressLine2: { type: String },
      city: { type: String, required: true },
      state: { type: String },
      postalCode: { type: String, required: true },
      country: { type: String, required: true },
      phone: { type: String, trim: true },
      mobile: { type: String, trim: true },
      mobileNumber: { type: String, trim: true },
      email: { type: String, trim: true },
    },
    subtotal: {
      type: Number,
      required: true,
    },
    tax: {
      type: Number,
      required: true,
      default: 0.0,
    },
    shippingPrice: {
      type: Number,
      required: true,
      default: 0.0,
    },
    totalPrice: {
      type: Number,
      required: true,
    },
    isPaid: {
      type: Boolean,
      required: true,
      default: false,
    },
    paymentMethod: {
      type: String,
      default: 'UPI',
    },
    paidAt: {
      type: Date,
    },
    utr: {
      type: String, // Unique Transaction Reference for UPI
    },
    payment: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Payment',
    },
    status: {
      type: String,
      enum: ['PENDING', 'PROCESSING', 'SHIPPED', 'DELIVERED', 'CANCELLED'],
      default: 'PENDING',
    },
    trackingUpdates: [
      {
        status: { type: String, required: true },
        location: { type: String },
        timestamp: { type: Date, default: Date.now },
        description: { type: String }
      }
    ]
  },
  {
    timestamps: true,
    toJSON: { transform: (_document, order) => {
      delete order.checkoutKey;
      delete order.checkoutHash;
      return order;
    } },
  }
);

orderSchema.index({ 'items.author': 1, isPaid: 1, createdAt: -1 });
orderSchema.index({ status: 1, createdAt: -1 });
orderSchema.index({ user: 1, createdAt: -1 });
orderSchema.index({ user: 1, checkoutKey: 1 }, { unique: true, partialFilterExpression: { checkoutKey: { $type: 'string' } } });
orderSchema.index({ isPaid: 1, createdAt: -1 });
orderSchema.index({ createdAt: -1 });

module.exports = mongoose.model('Order', orderSchema);
