const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const payoutDetailsSchema = new mongoose.Schema(
  {
    accountHolderName: { type: String, trim: true },
    bankName: { type: String, trim: true },
    accountNumber: { type: String, trim: true },
    ifscCode: { type: String, trim: true, uppercase: true },
    upiId: { type: String, trim: true },
    updatedAt: { type: Date }
  },
  { _id: false }
);

const savedAddressSchema = new mongoose.Schema(
  {
    label: { type: String, trim: true, default: 'Address' },
    fullName: { type: String, required: true, trim: true },
    addressLine1: { type: String, required: true, trim: true },
    addressLine2: { type: String, trim: true, default: '' },
    city: { type: String, required: true, trim: true },
    state: { type: String, trim: true, default: '' },
    postalCode: { type: String, required: true, trim: true },
    country: { type: String, required: true, trim: true },
    phone: { type: String, trim: true, default: '' },
    email: { type: String, trim: true, lowercase: true, default: '' },
    isDefault: { type: Boolean, default: false },
  },
  { timestamps: true }
);

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Please add a name'],
      trim: true,
    },
    email: {
      type: String,
      trim: true,
      lowercase: true,
      required: [true, 'Please add an email'],
      unique: true,
      match: [
        /^\w+([.-]?\w+)*@\w+([.-]?\w+)*(\.\w{2,3})+$/,
        'Please add a valid email',
      ],
    },
    password: {
      type: String,
      minlength: 6,
      select: false,
    },
    passwordResetToken: {
      type: String,
      select: false,
    },
    passwordResetExpires: {
      type: Date,
      select: false,
    },
    authVersion: { type: Number, default: 0, select: false },
    passwordResetRequestedAt: { type: Date, select: false },
    passwordResetPurpose: { type: String, select: false },
    authorInvitation: {
      type: new mongoose.Schema({
        id: String,
        recipient: String,
        from: String,
        origin: String,
        status: String,
        providerId: String,
        providerEvent: String,
        attempts: Number,
        requestedAt: Date,
        availableAt: Date
      }, { _id: false }),
      select: false
    },
    role: {
      type: String,
      enum: ['visitor', 'reader', 'author', 'admin'],
      default: 'reader',
    },
    profilePicture: {
      type: String,
      default: '',
    },
    bio: {
      type: String,
      default: '',
      trim: true,
      maxlength: 2000,
    },
    payoutDetails: {
      type: payoutDetailsSchema,
      select: false,
    },
    addresses: {
      type: [savedAddressSchema],
      default: [],
      validate: {
        validator: (addresses) => addresses.length <= 10,
        message: 'A maximum of 10 saved addresses is allowed',
      },
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    wishlist: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Book',
      },
    ],
    library: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Book',
      },
    ],
    royaltiesBalance: {
      type: Number,
      default: 0,
    },
  },
  {
    timestamps: true,
  }
);

userSchema.pre('save', async function () {
  if (!this.isModified('password') || !this.password) return;

  const salt = await bcrypt.genSalt(10);
  this.password = await bcrypt.hash(this.password, salt);
});

userSchema.methods.matchPassword = async function (enteredPassword) {
  if (!this.password) return false;
  return bcrypt.compare(enteredPassword, this.password);
};

userSchema.index({ role: 1, isActive: 1, createdAt: -1 });
userSchema.index({ createdAt: -1 });
userSchema.index({ passwordResetToken: 1 }, { sparse: true });
userSchema.index({ 'authorInvitation.availableAt': 1 }, { sparse: true });
const emailCollation = { locale: 'en', strength: 2 };
userSchema.index({ email: 1 }, { unique: true, collation: emailCollation, name: 'unique_email_case_insensitive' });

userSchema.statics.findExactEmail = async function findExactEmail(email, fields) {
  const users = await this.find({ email: String(email).trim().toLowerCase() })
    .collation(emailCollation).select(fields).limit(2);
  if (users.length > 1) {
    const error = new Error('Account identity requires administrative review');
    error.code = 'AMBIGUOUS_EMAIL';
    error.statusCode = 409;
    throw error;
  }
  return users[0] || null;
};

module.exports = mongoose.model('User', userSchema);

