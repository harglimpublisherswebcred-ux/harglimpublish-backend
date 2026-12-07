const { endpointInventory } = require('./apiInventory');
const { PUBLIC_BOOK_FIELDS } = require('../utils/publicBook');
const { EVENT_CATALOG } = require('../events/eventCatalog');
const { MAX_BOOK_LANGUAGE_LENGTH } = require('../utils/bookLanguage');

const languageProperty = { type: 'string', minLength: 1, maxLength: MAX_BOOK_LANGUAGE_LENGTH,
  description: 'Optional Unicode language name. Omit to preserve an existing or unknown value.' };

const successExample = {
  success: true,
  data: {}
};

const errorExample = {
  success: false,
  message: 'Error message'
};

const siteContentStringFields = [
  'homeHeroCtaText', 'homeFeaturedTitle', 'homeBestsellerTitle', 'homeCtaHeading',
  'homeCtaSubtitle', 'homeCtaButtonText', 'contactSupportEmail', 'contactAddressLine1',
  'contactAddressLine2', 'careersEmail', 'socialFacebook', 'socialTwitter',
  'socialInstagram', 'socialLinkedin', 'homeWhyChooseJson', 'aboutValuesJson',
  'aboutTeamJson', 'publishServicesJson', 'publishStepsJson', 'guidelinesSectionsJson',
  'guidelinesStepsJson', 'royaltyScheduleJson', 'royaltyExamplesJson', 'royaltyFaqsJson',
  'returnsStepsJson', 'returnsEligibleJson', 'returnsNotEligibleJson', 'returnsFaqsJson',
  'privacySectionsJson', 'termsSectionsJson', 'careersBenefitsJson'
];
const siteContentProperties = Object.fromEntries(siteContentStringFields.map((field) => [field, { type: 'string' }]));

const endpointExamples = {
  Authentication: { success: true, token: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...', data: { _id: '66b4f5a2a44d2c0012a9c100', name: 'Ghani Reader', email: 'user@example.com', role: 'reader' } },
  Books: { success: true, data: [{ _id: '66b4f5a2a44d2c0012a9c101', title: 'Enterprise Publishing Systems', slug: 'enterprise-publishing-systems', price: 499, status: 'published' }], pagination: { total: 1, page: 1, pages: 1 } },
  Categories: { success: true, data: [{ _id: '66b4f5a2a44d2c0012a9c102', name: 'Business Books', slug: 'business-books', active: true, featured: true, bookCount: 12 }], pagination: { total: 1, page: 1, limit: 10, pages: 1 } },
  Orders: { success: true, data: { _id: '66b4f5a2a44d2c0012a9c120', orderNumber: 'HM-20260710-0001', totalPrice: 998, isPaid: false, paymentMethod: 'UPI', payment: '66b4f5a2a44d2c0012a9c130', qrCodeDataUrl: 'data:image/png;base64,...' } },
  Uploads: { success: true, data: { url: 'https://res.cloudinary.com/demo/image/upload/sample.jpg', public_id: 'hm_uploads/sample' } },
  'Admin Categories': { success: true, data: { _id: '66b4f5a2a44d2c0012a9c102', name: 'Business Books', slug: 'business-books', active: true, featured: true, bookCount: 12 } },
  'Admin Operations': { success: true, data: { items: [], pagination: { total: 0, page: 1, limit: 20, pages: 0 } } },
  'Admin Invoices': { success: true, data: { invoiceNumber: 'INV-202607-000001', status: 'GENERATED', total: 998, currency: 'INR' } },
  'Admin Notifications': { success: true, data: { items: [], pagination: { total: 0, page: 1, limit: 20, pages: 0 } } },
  'Admin Shipments': { success: true, data: { shipmentNumber: 'SHP-202607-000001', status: 'CREATED' } },
  'Admin Analytics': { success: true, data: { report: 'dashboard', generatedAt: '2026-07-10T00:00:00.000Z', data: {} } },
  'Royalty Settlements': { success: true, data: { settlementNumber: 'SETTLE-20260808-1001', status: 'APPROVED', totalRoyalty: 500, currency: 'INR' } }
};

const schemas = {
  ApiSuccess: {
    type: 'object',
    properties: {
      success: { type: 'boolean', examples: [true] },
      data: { type: 'object' },
      message: { type: 'string' }
    }
  },
  Pagination: {
    type: 'object',
    properties: {
      total: { type: 'integer', minimum: 0 },
      page: { type: 'integer', minimum: 1 },
      limit: { type: 'integer', minimum: 1 },
      pages: { type: 'integer', minimum: 0 }
    }
  },
  PaginatedSuccess: {
    type: 'object',
    properties: {
      success: { type: 'boolean', examples: [true] },
      data: { type: 'array', items: { type: 'object' } },
      pagination: { $ref: '#/components/schemas/Pagination' }
    }
  },
  ApiError: {
    type: 'object',
    required: ['message'],
    properties: {
      success: { type: 'boolean', examples: [false] },
      status: { type: 'string', examples: ['error'] },
      error: { type: 'string', description: 'Machine-readable domain error code when available.' },
      message: { type: 'string' },
      stack: { type: 'string', description: 'Development only.' }
    }
  },
  User: {
    type: 'object',
    properties: {
      _id: { type: 'string' },
      name: { type: 'string' },
      email: { type: 'string', format: 'email' },
      role: { type: 'string', enum: ['visitor', 'reader', 'author', 'admin'] },
      profilePicture: { type: 'string' },
      createdAt: { type: 'string', format: 'date-time' },
      updatedAt: { type: 'string', format: 'date-time' }
    }
  },
  AuthCredentials: {
    type: 'object',
    required: ['token', 'refreshToken', 'refreshTokenExpiresAt', 'user'],
    properties: {
      token: { type: 'string', description: 'Bearer access JWT.' },
      refreshToken: { type: 'string', description: 'Opaque single-use refresh token.' },
      refreshTokenExpiresAt: { type: 'string', format: 'date-time' },
      user: { $ref: '#/components/schemas/User' }
    }
  },
  PublicAuthor: {
    type: 'object',
    required: ['_id', 'name'],
    properties: {
      _id: { type: 'string' }, name: { type: 'string' }, bio: { type: 'string' },
      profilePicture: { type: 'string' }, bookCount: { type: 'integer', minimum: 0, description: 'Included in directory results.' }
    }
  },
  Category: {
    type: 'object',
    properties: {
      _id: { type: 'string' },
      name: { type: 'string' },
      slug: { type: 'string' },
      description: { type: 'string' },
      shortDescription: { type: 'string' },
      image: { type: 'string' },
      banner: { type: 'string' },
      icon: { type: 'string' },
      seoTitle: { type: 'string' },
      seoDescription: { type: 'string' },
      parentCategory: { type: 'string', nullable: true },
      sortOrder: { type: 'number' },
      bookCount: { type: 'integer' },
      featured: { type: 'boolean' },
      active: { type: 'boolean' },
      isActive: { type: 'boolean', description: 'Legacy compatibility field synchronized with active.' },
      metadata: { type: 'object', additionalProperties: true },
      createdAt: { type: 'string', format: 'date-time' },
      updatedAt: { type: 'string', format: 'date-time' }
    }
  },
  Content: {
    type: 'object',
    properties: {
      key: { type: 'string', default: 'global' },
      hero: { type: 'object', additionalProperties: true },
      about: { type: 'object', additionalProperties: true },
      contact: { type: 'object', additionalProperties: true },
      faq: { type: 'array', items: { type: 'object', additionalProperties: true } },
      footer: { type: 'object', additionalProperties: true },
      socialLinks: { type: 'object', additionalProperties: true },
      seo: { type: 'object', additionalProperties: true },
      announcements: { type: 'array', items: { type: 'object', additionalProperties: true } },
      siteSettings: { type: 'object', additionalProperties: true },
      homeTitle: { type: 'string' },
      homeSubtitle: { type: 'string' },
      publishTitle: { type: 'string' },
      publishSubtitle: { type: 'string' },
      packagesJson: { type: 'string' },
      authorGuidelinesText: { type: 'string' },
      royaltySummary: { type: 'string' },
      announcementActive: { type: 'boolean' },
      announcementText: { type: 'string' },
      ...siteContentProperties,
      aboutTitle: { type: 'string', description: 'Compatibility alias for about.title.' },
      aboutSubtitle: { type: 'string', description: 'Compatibility alias for about.subtitle.' },
      aboutStory: { type: 'string', description: 'Compatibility alias for about.body.' },
      aboutMission: { type: 'string', description: 'Compatibility alias for about.mission.' },
      aboutVision: { type: 'string', description: 'Compatibility alias for about.vision.' },
      contactEmail: { type: 'string', description: 'Compatibility alias for contact.email.' },
      contactPhone: { type: 'string', description: 'Compatibility alias for contact.phone.' },
      contactAddress: { type: 'string', description: 'Compatibility alias for contact.address.' },
      contactHours: { type: 'string', description: 'Compatibility alias for contact.hours.' },
      faqsJson: { type: 'string', description: 'Compatibility JSON-string alias for faq.' },
      updatedAt: { type: 'string', format: 'date-time' }
    }
  },
  Book: {
    type: 'object',
    properties: {
      _id: { type: 'string' },
      title: { type: 'string' },
      slug: { type: 'string' },
      description: { type: 'string' },
      author: { oneOf: [{ type: 'string' }, { $ref: '#/components/schemas/User' }] },
      category: { oneOf: [{ type: 'string' }, { $ref: '#/components/schemas/Category' }] },
      price: { type: 'number' },
      royaltyPercentage: { type: 'number', minimum: 0, maximum: 100, default: 0 },
      printingCost: { type: 'number', minimum: 0, default: 0 },
      platformCharges: { type: 'number', minimum: 0, default: 0 },
      deliveryCharges: { type: 'number', minimum: 0, default: 0 },
      royaltyPerCopy: { type: 'number', minimum: 0, description: 'Admin/author operational view only when charge-based royalty is configured.' },
      coverImage: { type: 'string' },
      stock: { type: 'integer' },
      reservedStock: { type: 'integer' },
      ratings: { type: 'number' },
      reviewCount: { type: 'integer' },
      status: { type: 'string', enum: ['draft', 'published', 'archived'] },
      discountPrice: { type: 'number' },
      isBestseller: { type: 'boolean' },
      isFeatured: { type: 'boolean' },
      isNewRelease: { type: 'boolean' },
      isbn: { type: 'string' },
      language: languageProperty,
      pages: { type: 'integer' },
      format: { type: 'string', enum: ['hardcover', 'paperback', 'ebook', 'audiobook'] },
      createdAt: { type: 'string', format: 'date-time' },
      updatedAt: { type: 'string', format: 'date-time' }
    }
  },
  OrderItem: {
    type: 'object',
    properties: {
      book: { oneOf: [{ type: 'string' }, { $ref: '#/components/schemas/Book' }] },
      quantity: { type: 'integer', minimum: 1 },
      price: { type: 'number' },
      format: { type: 'string', enum: ['paperback', 'hardcover', 'ebook', 'audiobook'], description: 'Edition at checkout when recorded.' },
      royaltyPercentage: { type: 'number', minimum: 0, maximum: 100 },
      royaltyPerCopySnapshot: { type: 'number', minimum: 0 },
      printingCostSnapshot: { type: 'number', minimum: 0 },
      platformChargesSnapshot: { type: 'number', minimum: 0 },
      deliveryChargesSnapshot: { type: 'number', minimum: 0 }
    }
  },
  Order: {
    type: 'object',
    properties: {
      _id: { type: 'string' },
      orderNumber: { type: 'string' },
      user: { oneOf: [{ type: 'string' }, { $ref: '#/components/schemas/User' }] },
      items: { type: 'array', items: { $ref: '#/components/schemas/OrderItem' } },
      totalPrice: { type: 'number' },
      status: { type: 'string' },
      isPaid: { type: 'boolean' },
      paidAt: { type: 'string', format: 'date-time' },
      paymentMethod: { type: 'string' },
      utr: { type: 'string' },
      payment: { type: 'string' },
      qrCode: { type: 'string' },
      qrCodeDataUrl: { type: 'string' },
      createdAt: { type: 'string', format: 'date-time' }
    }
  },
  Payment: {
    type: 'object',
    properties: {
      _id: { type: 'string' },
      order: { type: 'string' },
      user: { type: 'string' },
      amount: { type: 'number' },
      currency: { type: 'string', examples: ['INR'] },
      provider: { type: 'string' },
      paymentMethod: { type: 'string' },
      status: { type: 'string' },
      utr: { type: 'string' },
      successfulPayment: { type: 'boolean' },
      activeIntent: { type: 'boolean' },
      expiresAt: { type: 'string', format: 'date-time' },
      verifiedAt: { type: 'string', format: 'date-time' }
    }
  },
  PaymentLedger: {
    type: 'object',
    properties: {
      ledgerId: { type: 'string' },
      paymentId: { type: 'string' },
      orderId: { type: 'string' },
      userId: { type: 'string' },
      eventType: { type: 'string' },
      previousStatus: { type: 'string' },
      currentStatus: { type: 'string' },
      amount: { type: 'number' },
      currency: { type: 'string' },
      provider: { type: 'string' },
      reference: { type: 'string' },
      createdAt: { type: 'string', format: 'date-time' }
    }
  },
  InventoryReservation: {
    type: 'object',
    properties: {
      _id: { type: 'string' },
      order: { type: 'string' },
      payment: { type: 'string' },
      book: { type: 'string' },
      quantity: { type: 'integer' },
      status: { type: 'string' },
      reservedAt: { type: 'string', format: 'date-time' },
      expiresAt: { type: 'string', format: 'date-time' }
    }
  },
  InventoryLedger: {
    type: 'object',
    properties: {
      _id: { type: 'string' },
      reservation: { type: 'string' },
      order: { type: 'string' },
      payment: { type: 'string' },
      book: { type: 'string' },
      eventType: { type: 'string' },
      quantity: { type: 'integer' },
      createdAt: { type: 'string', format: 'date-time' }
    }
  },
  Invoice: {
    type: 'object',
    properties: {
      _id: { type: 'string' },
      invoiceNumber: { type: 'string' },
      order: { type: 'string' },
      payment: { type: 'string' },
      customer: { type: 'string' },
      items: { type: 'array', items: { type: 'object' } },
      total: { type: 'number' },
      currency: { type: 'string' },
      status: { type: 'string' },
      generatedAt: { type: 'string', format: 'date-time' }
    }
  },
  Shipment: {
    type: 'object',
    properties: {
      _id: { type: 'string' },
      shipmentNumber: { type: 'string' },
      order: { type: 'string' },
      invoice: { type: 'string' },
      status: { type: 'string' },
      courier: { type: 'object', additionalProperties: true },
      tracking: { type: 'array', items: { type: 'object' } },
      createdAt: { type: 'string', format: 'date-time' }
    }
  },
  ShipmentLedger: {
    type: 'object',
    properties: {
      _id: { type: 'string' },
      shipment: { type: 'string' },
      order: { type: 'string' },
      eventType: { type: 'string' },
      previousStatus: { type: 'string' },
      currentStatus: { type: 'string' },
      createdAt: { type: 'string', format: 'date-time' }
    }
  },
  Notification: {
    type: 'object',
    properties: {
      _id: { type: 'string' },
      user: { type: 'string' },
      eventType: { type: 'string' },
      channel: { type: 'string' },
      subject: { type: 'string' },
      status: { type: 'string' },
      retryCount: { type: 'integer' },
      sentAt: { type: 'string', format: 'date-time' }
    }
  },
  AnalyticsEvent: {
    type: 'object',
    properties: {
      eventId: { type: 'string' },
      eventType: { type: 'string' },
      occurredAt: { type: 'string', format: 'date-time' },
      bucketDay: { type: 'string' },
      amount: { type: 'number' },
      quantity: { type: 'number' },
      metadata: { type: 'object', additionalProperties: true }
    }
  },
  RegisterRequest: {
    type: 'object',
    required: ['name', 'email', 'password'],
    properties: {
      name: { type: 'string', minLength: 2 },
      email: { type: 'string', format: 'email' },
      password: { type: 'string', minLength: 6 }
    }
  },
  LoginRequest: {
    type: 'object',
    required: ['email', 'password'],
    properties: {
      email: { type: 'string', format: 'email' },
      password: { type: 'string' }
    }
  },
  GoogleLoginRequest: {
    type: 'object',
    required: ['credential'],
    additionalProperties: false,
    properties: {
      credential: {
        type: 'string',
        maxLength: 4096,
        description: 'Google Identity Services ID token. Backend verifies signature, expiry, issuer, and audience against GOOGLE_CLIENT_ID.'
      }
    }
  },
  OrderCreateRequest: {
    type: 'object',
    required: ['items', 'shippingAddress'],
    properties: {
      items: {
        type: 'array',
        minItems: 1,
        items: {
          type: 'object',
          required: ['book', 'quantity'],
          properties: {
            book: { type: 'string', description: 'Book ObjectId.' },
            quantity: { type: 'integer', minimum: 1 }
          }
        }
      },
      shippingAddress: {
        type: 'object',
        required: ['fullName', 'addressLine1', 'city', 'postalCode', 'country'],
        properties: {
          fullName: { type: 'string' },
          addressLine1: { type: 'string' },
          addressLine2: { type: 'string' },
          city: { type: 'string' },
          state: { type: 'string' },
          postalCode: { type: 'string' },
          country: { type: 'string' },
          email: { type: 'string', format: 'email', description: 'Optional delivery/contact email.' },
          phone: { type: 'string', description: 'Customer mobile/contact number. Preferred field for new frontend checkout.' },
          mobile: { type: 'string', description: 'Compatibility alias accepted and normalized to phone.' },
          mobileNumber: { type: 'string', description: 'Compatibility alias accepted and normalized to phone.' }
        }
      },
      customerEmail: { type: 'string', format: 'email', description: 'Optional top-level contact email copied to the order.' },
      email: { type: 'string', format: 'email', description: 'Compatibility alias for customerEmail.' },
      customerPhone: { type: 'string', description: 'Optional top-level contact/mobile number copied to the order.' },
      phone: { type: 'string', description: 'Compatibility alias for customerPhone.' },
      paymentMethod: { type: 'string', default: 'UPI', examples: ['UPI'] }
    }
  },
  PaymentVerificationRequest: {
    type: 'object',
    required: ['utr'],
    properties: {
      utr: { type: 'string', pattern: '^[A-Z0-9-]{6,64}$' }
    }
  },
  StatusUpdateRequest: {
    type: 'object',
    required: ['status'],
    properties: {
      status: { type: 'string' },
      reason: { type: 'string' },
      description: { type: 'string' },
      location: { type: 'string' },
      occurredAt: { type: 'string', format: 'date-time' }
    }
  },
  RejectPaymentRequest: {
    type: 'object',
    properties: {
      reason: { type: 'string', maxLength: 500 }
    }
  },
  UserUpdateRequest: {
    type: 'object',
    properties: {
      name: { type: 'string' },
      bio: { type: 'string', description: 'Accepted by controller but currently not persisted in User schema.' },
      profilePicture: { type: 'string', format: 'uri' }
    }
  },
  SavedAddress: {
    type: 'object',
    required: ['fullName', 'addressLine1', 'city', 'postalCode', 'country'],
    properties: {
      _id: { type: 'string' },
      label: { type: 'string', default: 'Address' },
      fullName: { type: 'string' },
      addressLine1: { type: 'string' },
      addressLine2: { type: 'string' },
      city: { type: 'string' },
      state: { type: 'string' },
      postalCode: { type: 'string' },
      country: { type: 'string' },
      phone: { type: 'string' },
      mobile: { type: 'string', description: 'Compatibility alias normalized to phone.' },
      mobileNumber: { type: 'string', description: 'Compatibility alias normalized to phone.' },
      email: { type: 'string', format: 'email' },
      isDefault: { type: 'boolean' }
    }
  },
  SavedAddressesRequest: {
    type: 'object',
    required: ['addresses'],
    properties: {
      addresses: {
        type: 'array',
        maxItems: 10,
        items: { $ref: '#/components/schemas/SavedAddress' }
      }
    }
  },
  ContactRequest: {
    type: 'object',
    required: ['name', 'email', 'message'],
    properties: {
      name: { type: 'string', maxLength: 120 },
      email: { type: 'string', format: 'email' },
      phone: { type: 'string', maxLength: 30 },
      mobile: { type: 'string', description: 'Compatibility alias for phone.' },
      subject: { type: 'string', maxLength: 200 },
      message: { type: 'string', maxLength: 5000 },
      source: { type: 'string', default: 'website' },
      page: { type: 'string', description: 'Optional frontend page/context metadata.' }
    }
  },
  AuthorProfileUpdateRequest: {
    type: 'object',
    additionalProperties: false,
    properties: {
      name: { type: 'string' },
      bio: { type: 'string', maxLength: 2000 },
      profilePicture: { type: ['string', 'null'], description: 'Image URL returned by an upload to the configured Cloudinary account. Send null or an empty string to clear.' },
      profileImage: { type: ['string', 'null'], format: 'uri', description: 'Compatibility alias for profilePicture; send null or an empty string to clear.' }
    }
  },
  AuthorPaymentDetailsRequest: {
    type: 'object',
    additionalProperties: true,
    properties: {
      paymentDetails: {
        type: 'object',
        description: 'Partial update. Omitted fields preserve existing values; empty strings clear individual fields. The response never includes the raw account number.',
        properties: {
          accountHolderName: { type: 'string' },
          bankName: { type: 'string' },
          accountNumber: { type: 'string' },
          ifscCode: { type: 'string' },
          upiId: { type: 'string' }
        }
      },
      payoutDetails: {
        type: 'object',
        description: 'Compatibility alias for paymentDetails.'
      }
    }
  },
  WishlistRequest: {
    type: 'object',
    required: ['bookId'],
    properties: {
      bookId: { type: 'string' }
    }
  },
  AuthorBookCreateRequest: {
    type: 'object',
    required: ['title', 'description', 'category'],
    properties: {
      title: { type: 'string' },
      description: { type: 'string' },
      category: { type: 'string', description: 'Category ObjectId.' },
      mrp: { type: 'number', minimum: 0, description: 'Canonical book price. Preferred field for new frontend code.' },
      price: { type: 'number', minimum: 0, description: 'Legacy compatibility alias for mrp. If supplied with mrp, both values must match.' },
      format: { type: 'string', enum: ['hardcover', 'paperback', 'ebook', 'audiobook'], default: 'paperback' },
      coverImage: { type: 'string', format: 'uri' },
      isbn: { type: 'string' },
      language: languageProperty,
      pages: { type: 'integer', minimum: 1 }
    }
  },
  AuthorBookUpdateRequest: {
    type: 'object',
    properties: {
      title: { type: 'string' },
      description: { type: 'string' },
      category: { type: 'string', description: 'Category ObjectId.' },
      mrp: { type: 'number', minimum: 0, description: 'Canonical book price. Preferred field for new frontend code.' },
      price: { type: 'number', minimum: 0, description: 'Legacy compatibility alias for mrp. If supplied with mrp, both values must match.' },
      format: { type: 'string', enum: ['hardcover', 'paperback', 'ebook', 'audiobook'] },
      coverImage: { type: 'string', format: 'uri' },
      isbn: { type: 'string' },
      language: languageProperty,
      pages: { type: 'integer', minimum: 1 }
    }
  },
  AdminBookCreateRequest: {
    type: 'object',
    description: 'Admin book creation payload. slug is server-owned, generated from title, URL-safe, and unique. Frontend should not send slug. Book.mrp is canonical; price is a temporary compatibility alias.',
    required: ['title', 'description', 'category', 'mrp'],
    properties: {
      title: { type: 'string' },
      description: { type: 'string' },
      author: { type: 'string', description: 'Optional author ObjectId. Defaults to current admin user when omitted.' },
      category: { type: 'string', description: 'Category ObjectId.' },
      mrp: { type: 'number', minimum: 0, description: 'Canonical book price. Preferred field for new frontend code.' },
      price: { type: 'number', minimum: 0, description: 'Legacy compatibility alias for mrp. If supplied with mrp, both values must match.' },
      royaltyPercentage: { type: 'number', minimum: 0, maximum: 100, default: 0 },
      printingCost: { type: 'number', minimum: 0, default: 0 },
      platformCharges: { type: 'number', minimum: 0, default: 0 },
      deliveryCharges: { type: 'number', minimum: 0, default: 0 },
      coverImage: { type: 'string', format: 'uri' },
      stock: { type: 'integer', minimum: 0 },
      reservedStock: { type: 'integer', minimum: 0 },
      status: { type: 'string', enum: ['draft', 'published', 'archived'], default: 'draft' },
      discountPrice: { type: 'number' },
      isBestseller: { type: 'boolean' },
      isFeatured: { type: 'boolean' },
      isNewRelease: { type: 'boolean' },
      isbn: { type: 'string' },
      language: languageProperty,
      pages: { type: 'integer', minimum: 1 },
      format: { type: 'string', enum: ['hardcover', 'paperback', 'ebook', 'audiobook'], default: 'paperback' }
    }
  },
  AdminBookUpdateRequest: {
    type: 'object',
    description: 'Admin book update payload. slug is stable after creation and remains server-owned. Title updates do not regenerate slug.',
    properties: {
      title: { type: 'string' },
      description: { type: 'string' },
      author: { type: 'string' },
      category: { type: 'string' },
      mrp: { type: 'number', minimum: 0, description: 'Canonical book price. Preferred field for new frontend code.' },
      price: { type: 'number', minimum: 0, description: 'Legacy compatibility alias for mrp. If supplied with mrp, both values must match.' },
      royaltyPercentage: { type: 'number', minimum: 0, maximum: 100, default: 0 },
      printingCost: { type: 'number', minimum: 0 },
      platformCharges: { type: 'number', minimum: 0 },
      deliveryCharges: { type: 'number', minimum: 0 },
      coverImage: { type: 'string', format: 'uri' },
      stock: { type: 'integer', minimum: 0 },
      reservedStock: { type: 'integer', minimum: 0 },
      status: { type: 'string', enum: ['draft', 'published', 'archived'] },
      discountPrice: { type: 'number' },
      isBestseller: { type: 'boolean' },
      isFeatured: { type: 'boolean' },
      isNewRelease: { type: 'boolean' },
      isbn: { type: 'string' },
      language: languageProperty,
      pages: { type: 'integer', minimum: 1 },
      format: { type: 'string', enum: ['hardcover', 'paperback', 'ebook', 'audiobook'] }
    }
  },
  BookCreateRequest: {
    type: 'object',
    description: 'Backward-compatible alias for AdminBookCreateRequest. New docs should prefer AdminBookCreateRequest or AuthorBookCreateRequest.',
    allOf: [{ $ref: '#/components/schemas/AdminBookCreateRequest' }]
  },
  BookUpdateRequest: {
    type: 'object',
    description: 'Backward-compatible alias for AdminBookUpdateRequest. New docs should prefer AdminBookUpdateRequest or AuthorBookUpdateRequest.',
    allOf: [{ $ref: '#/components/schemas/AdminBookUpdateRequest' }]
  },
  BookSubmissionRequest: {
    type: 'object',
    required: ['fileUrl', 'packageId'],
    properties: {
      fileUrl: { type: 'string', format: 'uri', description: 'Uploaded manuscript URL. documentUrl or manuscriptUrl are accepted compatibility aliases.' },
      documentUrl: { type: 'string', format: 'uri', description: 'Compatibility alias for fileUrl.' },
      manuscriptUrl: { type: 'string', format: 'uri', description: 'Compatibility alias for fileUrl.' },
      packageId: { type: 'string', description: 'Required active PublishPackage ObjectId.' },
      genre: { type: 'string', description: 'Optional. Defaults from category name or General.' },
      wordCount: { type: 'integer', minimum: 1, description: 'Optional. Defaults from pages * 300 or 25000.' },
      pages: { type: 'integer', minimum: 1, description: 'Optional helper for deriving wordCount when wordCount is omitted.' }
    }
  },
  EditorialReasonRequest: {
    type: 'object',
    properties: {
      reason: { type: 'string', description: 'Optional admin reason. Runtime supplies a default when omitted.' }
    }
  },
  EditorialNotesRequest: {
    type: 'object',
    properties: {
      notes: { type: 'string', description: 'Optional admin notes. Runtime supplies a default when omitted.' }
    }
  },
  CategoryCreateRequest: {
    type: 'object',
    required: ['name'],
    properties: {
      name: { type: 'string' },
      slug: { type: 'string', description: 'Optional. Generated from name when omitted.' },
      description: { type: 'string' },
      shortDescription: { type: 'string' },
      image: { type: 'string', format: 'uri' },
      banner: { type: 'string', format: 'uri' },
      icon: { type: 'string' },
      seoTitle: { type: 'string' },
      seoDescription: { type: 'string' },
      parentCategory: { type: 'string', nullable: true },
      sortOrder: { type: 'number', default: 0 },
      featured: { type: 'boolean', default: false },
      active: { type: 'boolean', default: true },
      metadata: { type: 'object', additionalProperties: true }
    }
  },
  CategoryUpdateRequest: {
    type: 'object',
    properties: {
      name: { type: 'string' },
      slug: { type: 'string' },
      description: { type: 'string' },
      shortDescription: { type: 'string' },
      image: { type: 'string', format: 'uri' },
      banner: { type: 'string', format: 'uri' },
      icon: { type: 'string' },
      seoTitle: { type: 'string' },
      seoDescription: { type: 'string' },
      parentCategory: { type: 'string', nullable: true },
      sortOrder: { type: 'number' },
      featured: { type: 'boolean' },
      active: { type: 'boolean' },
      metadata: { type: 'object', additionalProperties: true }
    }
  },
  CategoryStatusRequest: {
    type: 'object',
    required: ['active'],
    properties: {
      active: { type: 'boolean' }
    }
  },
  RefreshTokenRequest: {
    type: 'object',
    properties: {
      refreshToken: { type: 'string', description: 'Opaque refresh token issued by login/register/reset-password.' }
    }
  },
  LogoutRequest: {
    type: 'object',
    properties: {
      refreshToken: { type: 'string', description: 'Refresh token to revoke. Optional when bearer token is supplied.' },
      all: { type: 'boolean', default: false, description: 'Revoke all active sessions for the authenticated user.' }
    }
  },
  ResetPasswordRequest: {
    type: 'object',
    required: ['password'],
    properties: { password: { type: 'string', minLength: 6 } }
  },
  ChangePasswordRequest: {
    type: 'object',
    required: ['currentPassword', 'password'],
    properties: {
      currentPassword: { type: 'string', minLength: 6 },
      password: { type: 'string', minLength: 6 }
    }
  },  ForgotPasswordRequest: {
    type: 'object',
    required: ['email'],
    properties: { email: { type: 'string', format: 'email' } }
  },
  PasswordResetRequest: {
    type: 'object',
    required: ['password'],
    properties: { password: { type: 'string', minLength: 6 } }
  },
  AuthorApplicationRequest: {
    type: 'object',
    properties: {
      penName: { type: 'string' },
      fullName: { type: 'string', description: 'Optional contact name; defaults to the authenticated account name.' },
      email: { type: 'string', format: 'email', description: 'Optional contact email; defaults to the authenticated account email.' },
      phone: { type: 'string' },
      bio: { type: 'string' },
      portfolioUrl: { type: 'string', format: 'uri' },
      experience: { type: 'string' }
    }
  },
  AuthorApplicationStatusRequest: {
    type: 'object',
    required: ['status'],
    properties: { status: { type: 'string', enum: ['approved', 'rejected'] } }
  },
  PublishingTermsAcceptanceRequest: {
    type: 'object',
    required: ['version'],
    properties: {
      version: { type: 'string', description: 'Exact current version returned by GET /api/publishing-terms.' }
    }
  },
  PublishingTermsConfiguration: {
    type: 'object',
    required: ['currentVersion', 'effectiveAt', 'enforcementEnabled', 'sections', 'authorGuidelinesText'],
    properties: {
      currentVersion: { type: ['string', 'null'] },
      effectiveAt: { type: ['string', 'null'], format: 'date-time' },
      enforcementEnabled: { type: 'boolean' },
      sections: { type: 'array', items: { type: 'object', required: ['title', 'content'],
        properties: { title: { type: 'string' }, content: { type: 'string' } } } },
      authorGuidelinesText: { type: 'string' }
    }
  },
  PublishingTermsStatus: {
    type: 'object',
    required: ['currentVersion', 'effectiveAt', 'enforcementEnabled', 'accepted', 'requiresAcceptance', 'acceptedVersion', 'acceptedAt'],
    properties: {
      currentVersion: { type: ['string', 'null'] },
      effectiveAt: { type: ['string', 'null'], format: 'date-time' },
      enforcementEnabled: { type: 'boolean' },
      accepted: { type: 'boolean' },
      requiresAcceptance: { type: 'boolean' },
      acceptedVersion: { type: ['string', 'null'] },
      acceptedAt: { type: ['string', 'null'], format: 'date-time' }
    }
  },
  PublishingTermsAcceptance: {
    type: 'object', required: ['_id', 'version', 'acceptedAt'],
    properties: { _id: { type: 'string' }, version: { type: 'string' }, acceptedAt: { type: 'string', format: 'date-time' } }
  },
  CourierCapability: {
    type: 'object',
    required: ['provider', 'name', 'mode', 'available', 'supportsAutomaticBooking', 'supportsManualTracking', 'status'],
    properties: {
      provider: { type: 'string', examples: ['manual'] }, name: { type: 'string' },
      mode: { type: 'string', enum: ['MANUAL', 'EXTERNAL'] }, available: { type: 'boolean' },
      supportsAutomaticBooking: { type: 'boolean' }, supportsManualTracking: { type: 'boolean' },
      status: { type: 'string', enum: ['AVAILABLE', 'NOT_CONFIGURED'] }
    }
  },
  RuntimeMetrics: {
    type: 'object', required: ['startedAt', 'uptimeSeconds', 'requests', 'memoryBytes'],
    properties: {
      startedAt: { type: 'string', format: 'date-time' }, uptimeSeconds: { type: 'integer', minimum: 0 },
      requests: {
        type: 'object', required: ['total', 'inFlight', 'statusClasses', 'sampleSize', 'durationMs'],
        properties: {
          total: { type: 'integer', minimum: 0, description: 'Completed requests since process start.' },
          inFlight: { type: 'integer', minimum: 0 }, sampleSize: { type: 'integer', minimum: 0, maximum: 2000 },
          statusClasses: { type: 'object', required: ['2xx', '3xx', '4xx', '5xx'],
            properties: Object.fromEntries(['2xx', '3xx', '4xx', '5xx'].map(key => [key, { type: 'integer', minimum: 0 }])) },
          durationMs: { type: 'object', description: 'Request durations in milliseconds.', required: ['average', 'p50', 'p95', 'p99'],
            properties: Object.fromEntries(['average', 'p50', 'p95', 'p99'].map(key => [key, { type: 'integer', minimum: 0 }])) }
        }
      },
      memoryBytes: { type: 'object', description: 'Process memory in bytes.', required: ['rss', 'heapTotal', 'heapUsed', 'external'],
        properties: Object.fromEntries(['rss', 'heapTotal', 'heapUsed', 'external'].map(key => [key, { type: 'integer', minimum: 0 }])) }
    }
  },
  ReviewRequest: {
    type: 'object',
    properties: { book: { type: 'string' }, bookId: { type: 'string' }, rating: { type: 'integer', minimum: 1, maximum: 5 }, comment: { type: 'string' } }
  },
  ReviewCreateRequest: {
    type: 'object',
    required: ['book', 'rating', 'comment'],
    properties: { book: { type: 'string' }, rating: { type: 'integer', minimum: 1, maximum: 5 }, comment: { type: 'string' } }
  },
  ReviewUpdateRequest: {
    type: 'object',
    properties: { rating: { type: 'integer', minimum: 1, maximum: 5 }, comment: { type: 'string' } }
  },
  ReviewModerationRequest: {
    type: 'object',
    required: ['status'],
    properties: { status: { type: 'string', enum: ['approved', 'pending', 'rejected'] } }
  },
  ContentUpdateRequest: {
    type: 'object',
    properties: {
      hero: { type: 'object', additionalProperties: true },
      about: { type: 'object', additionalProperties: true },
      contact: { type: 'object', additionalProperties: true },
      faq: { type: 'array', items: { type: 'object', additionalProperties: true } },
      footer: { type: 'object', additionalProperties: true },
      socialLinks: { type: 'object', additionalProperties: true },
      seo: { type: 'object', additionalProperties: true },
      announcements: { type: 'array', items: { type: 'object', additionalProperties: true } },
      siteSettings: { type: 'object', additionalProperties: true },
      homeTitle: { type: 'string' },
      homeSubtitle: { type: 'string' },
      publishTitle: { type: 'string' },
      publishSubtitle: { type: 'string' },
      packagesJson: { type: 'string' },
      authorGuidelinesText: { type: 'string' },
      royaltySummary: { type: 'string' },
      announcementActive: { type: 'boolean' },
      announcementText: { type: 'string' },
      adminProfileImage: { type: 'string', format: 'uri', description: 'Admin-only. Excluded from public GET /api/content.' },
      ...siteContentProperties,
      aboutTitle: { type: 'string', description: 'Compatibility alias for about.title.' },
      aboutSubtitle: { type: 'string', description: 'Compatibility alias for about.subtitle.' },
      aboutStory: { type: 'string', description: 'Compatibility alias for about.body.' },
      aboutMission: { type: 'string', description: 'Compatibility alias for about.mission.' },
      aboutVision: { type: 'string', description: 'Compatibility alias for about.vision.' },
      contactEmail: { type: 'string', description: 'Compatibility alias for contact.email.' },
      contactPhone: { type: 'string', description: 'Compatibility alias for contact.phone.' },
      contactAddress: { type: 'string', description: 'Compatibility alias for contact.address.' },
      contactHours: { type: 'string', description: 'Compatibility alias for contact.hours.' },
      faqsJson: { type: 'string', description: 'JSON-string compatibility alias for faq.' }
    }
  },
  AdminUserUpdateRequest: {
    type: 'object',
    properties: {
      role: { type: 'string', enum: ['user', 'visitor', 'reader', 'author', 'admin'], description: 'user is normalized to reader.' },
      isActive: { type: 'boolean' },
      status: { type: 'string', enum: ['Active', 'Suspended'], description: 'Frontend compatibility alias for isActive.' }
    }
  },
  AdminUserCreateRequest: {
    type: 'object',
    required: ['name', 'email'],
    properties: {
      name: { type: 'string', minLength: 2 },
      email: { type: 'string', format: 'email' },
      password: { type: 'string', minLength: 6, description: 'Required except when role=author. Omit for a seven-day set-password invitation.' },
      role: { type: 'string', enum: ['user', 'visitor', 'reader', 'author', 'admin'], default: 'reader', description: 'Admin-only role assignment. user is normalized to reader.' },
      isActive: { type: 'boolean', default: true },
      status: { type: 'string', enum: ['Active', 'Suspended'], description: 'Frontend compatibility alias for isActive.' }
    }
  },
  UserRoleRequest: {
    type: 'object',
    required: ['role'],
    properties: { role: { type: 'string', enum: ['user', 'visitor', 'reader', 'author', 'admin'], description: 'user is normalized to reader for frontend compatibility.' } }
  },
  UserStatusRequest: {
    type: 'object',
    required: ['isActive'],
    properties: { isActive: { type: 'boolean' } }
  },
  AdminRoleUpdateRequest: {
    type: 'object',
    required: ['role'],
    properties: { role: { type: 'string', enum: ['user', 'visitor', 'reader', 'author', 'admin'], description: 'user is normalized to reader for frontend compatibility.' } }
  },
  AdminUserStatusRequest: {
    type: 'object',
    required: ['isActive'],
    properties: { isActive: { type: 'boolean' } }
  },
  AdminPasswordResetRequest: {
    type: 'object',
    required: ['password'],
    properties: { password: { type: 'string', minLength: 6 } }
  },
  PublishPackage: {
    type: 'object',
    properties: {
      _id: { type: 'string' },
      name: { type: 'string' },
      description: { type: 'string' },
      price: { type: 'number', minimum: 0 },
      features: { type: 'array', items: { type: 'string' } },
      tagline: { type: 'string' },
      highlighted: { type: 'boolean' },
      badge: { type: 'string' },
      sortOrder: { type: 'number' },
      isActive: { type: 'boolean' },
      createdAt: { type: 'string', format: 'date-time' },
      updatedAt: { type: 'string', format: 'date-time' }
    }
  },
  PublishPackageCreateRequest: {
    type: 'object',
    required: ['name', 'description', 'price'],
    properties: {
      name: { type: 'string' },
      description: { type: 'string' },
      price: { type: 'number', minimum: 0 },
      features: { type: 'array', items: { type: 'string' } },
      tagline: { type: 'string' },
      highlighted: { type: 'boolean' },
      badge: { type: 'string' },
      sortOrder: { type: 'number' },
      isActive: { type: 'boolean', default: true }
    }
  },
  PublishPackageUpdateRequest: {
    type: 'object',
    description: 'Partial update. At least one documented field is required.',
    properties: {
      name: { type: 'string' },
      description: { type: 'string' },
      price: { type: 'number', minimum: 0 },
      features: { type: 'array', items: { type: 'string' } },
      tagline: { type: 'string' },
      highlighted: { type: 'boolean' },
      badge: { type: 'string' },
      sortOrder: { type: 'number' },
      isActive: { type: 'boolean' }
    }
  },
  PublishRequestCreate: {
    type: 'object',
    required: ['title', 'genre', 'wordCount', 'packageId', 'fileUrl'],
    properties: {
      title: { type: 'string' },
      genre: { type: 'string' },
      wordCount: { type: 'integer', minimum: 1 },
      packageId: { type: 'string', description: 'PublishPackage ObjectId.' },
      fileUrl: { type: 'string', format: 'uri' }
    }
  },
  CourierAssignRequest: {
    type: 'object',
    properties: {
      provider: { type: 'string', default: 'manual' },
      serviceName: { type: 'string', default: 'Manual Courier' },
      courierName: { type: 'string', description: 'Compatibility alias for serviceName.' },
      trackingNumber: { type: 'string' },
      trackingUrl: { type: 'string' },
      estimatedDelivery: { type: 'string', format: 'date-time' }
    }
  },
  PaymentActionRequest: {
    type: 'object',
    properties: {
      reason: { type: 'string', maxLength: 500 },
      metadata: { type: 'object', additionalProperties: true }
    }
  },
  QRRegenerateRequest: {
    type: 'object',
    properties: {
      force: { type: 'boolean', default: true },
      reason: { type: 'string', default: 'Admin QR regeneration' }
    }
  },
  NotificationRetryRequest: {
    type: 'object',
    properties: {
      reason: { type: 'string' },
      force: { type: 'boolean', default: false }
    }
  },
  ShipmentCancelRequest: {
    type: 'object',
    properties: {
      reason: { type: 'string' }
    }
  },
  AuthorAccessPlanRequest: {
    type: 'object',
    required: ['amount'],
    properties: {
      name: { type: 'string', default: 'Author Dashboard Access' },
      description: { type: 'string', default: 'One-time author dashboard operational access plan' },
      amount: { type: 'number', minimum: 0 },
      currency: { type: 'string', default: 'INR' },
      status: { type: 'string', enum: ['DRAFT', 'ACTIVE', 'ARCHIVED'], default: 'ACTIVE' },
      version: { type: 'integer', minimum: 1 }
    }
  },
  AuthorAccessGrantRequest: {
    type: 'object',
    required: ['userId'],
    properties: {
      userId: { type: 'string', description: 'Author user ObjectId to grant dashboard entitlement.' },
      reason: { type: 'string', description: 'Optional audit reason.' }
    }
  },
  AuthorAccessReasonRequest: {
    type: 'object',
    properties: {
      reason: { type: 'string', description: 'Optional audit reason. userId comes from the URL path.' }
    }
  },
  SettlementPreviewRequest: {
    type: 'object',
    required: ['authorId'],
    properties: {
      authorId: { type: 'string', description: 'Author user ObjectId.' },
      from: { type: 'string', format: 'date-time', description: 'Optional sales window start.' },
      to: { type: 'string', format: 'date-time', description: 'Optional sales window end.' }
    }
  },
  SettlementCreateRequest: {
    type: 'object',
    required: ['authorId', 'periodStart', 'periodEnd'],
    properties: {
      authorId: { type: 'string', description: 'Author user ObjectId.' },
      periodStart: { type: 'string', format: 'date-time' },
      periodEnd: { type: 'string', format: 'date-time' }
    }
  },
  SettlementMarkPaidRequest: {
    type: 'object',
    required: ['transactionReference'],
    properties: {
      paymentMethod: { type: 'string', enum: ['MANUAL_BANK_TRANSFER', 'MANUAL_UPI', 'CHEQUE', 'OTHER'], default: 'MANUAL_BANK_TRANSFER' },
      transactionReference: { type: 'string', description: 'External/manual payout reference recorded by admin.' },
      paidAt: { type: 'string', format: 'date-time', description: 'Optional. Defaults to current server time.' },
      notes: { type: 'string' }
    }
  },
  SettlementCancelRequest: {
    type: 'object',
    properties: {
      reason: { type: 'string', default: 'Cancelled by admin' }
    }
  },
  ManualRoyaltyItem: {
    type: 'object',
    properties: {
      book: { type: 'string' },
      bookTitle: { type: 'string' },
      royaltyPerBook: { type: 'number', minimum: 0 },
      unitsSold: { type: 'integer', minimum: 1 },
      totalRoyalty: { type: 'number', minimum: 0 }
    }
  },
  ManualRoyaltyStatement: {
    type: 'object',
    required: ['_id', 'author', 'items', 'totalUnits', 'totalRoyalty', 'currency', 'status'],
    properties: {
      _id: { type: 'string' },
      author: { oneOf: [{ type: 'string' }, { $ref: '#/components/schemas/User' }] },
      createdBy: { oneOf: [{ type: 'string' }, { $ref: '#/components/schemas/User' }] },
      replacementFor: { type: 'string', description: 'ID of the void statement this statement replaces. Admin view.' },
      periodStart: { type: 'string', format: 'date-time' },
      periodEnd: { type: 'string', format: 'date-time' },
      note: { type: 'string' },
      items: { type: 'array', items: { $ref: '#/components/schemas/ManualRoyaltyItem' } },
      totalUnits: { type: 'integer' },
      totalRoyalty: { type: 'number' },
      currency: { type: 'string', enum: ['INR'] },
      status: { type: 'string', enum: ['RECORDED', 'VOID'] },
      voidReason: { type: 'string' },
      voidedAt: { type: 'string', format: 'date-time' },
      voidedBy: { oneOf: [{ type: 'string' }, { $ref: '#/components/schemas/User' }] },
      createdAt: { type: 'string', format: 'date-time' },
      updatedAt: { type: 'string', format: 'date-time' }
    }
  },
  ManualRoyaltyCreateRequest: {
    type: 'object',
    required: ['authorId', 'items'],
    properties: {
      authorId: { type: 'string' },
      replacementFor: { type: 'string', pattern: '^[0-9a-fA-F]{24}$', description: 'Optional ID of a void statement for the same author. One recorded replacement is allowed per original.' },
      periodStart: { type: 'string', format: 'date-time' },
      periodEnd: { type: 'string', format: 'date-time' },
      note: { type: 'string', maxLength: 2000 },
      items: {
        type: 'array', minItems: 1, maxItems: 100,
        items: {
          type: 'object', required: ['royaltyPerBook', 'unitsSold'],
          anyOf: [{ required: ['bookId'] }, { required: ['bookTitle'] }],
          properties: {
            bookId: { type: 'string' },
            bookTitle: { type: 'string', description: 'Required for an unlinked line. For linked lines the backend uses the title from bookId.' },
            royaltyPerBook: { type: 'number', exclusiveMinimum: 0, multipleOf: 0.01 },
            unitsSold: { type: 'integer', minimum: 1 }
          }
        }
      }
    }
  },
  ManualRoyaltyVoidRequest: {
    type: 'object',
    required: ['reason'],
    properties: { reason: { type: 'string', maxLength: 500 } }
  },
  MultipartSpotlightCreateRequest: {
    type: 'object',
    required: ['image', 'author_name'],
    properties: {
      image: { type: 'string', format: 'binary', description: 'JPG, PNG, or WebP; maximum 10 MB.' },
      author_name: { type: 'string', maxLength: 120 },
      caption: { type: 'string', maxLength: 500 },
      authorId: { type: 'string', description: 'Optional active author User ObjectId.' },
      sortOrder: { type: 'number', default: 0 },
      isActive: { type: 'boolean', default: true }
    }
  },
  MultipartSpotlightUpdateRequest: {
    type: 'object',
    properties: {
      image: { type: 'string', format: 'binary', description: 'Optional replacement JPG, PNG, or WebP; maximum 10 MB.' },
      author_name: { type: 'string', maxLength: 120 },
      caption: { type: 'string', maxLength: 500 },
      authorId: { type: 'string', description: 'Optional active author User ObjectId. Empty value removes the link.' },
      sortOrder: { type: 'number' },
      isActive: { type: 'boolean' }
    }
  },
  MultipartImageRequest: {
    type: 'object',
    required: ['image'],
    properties: {
      image: {
        type: 'string',
        format: 'binary',
        description: 'Multipart field name: image. Allowed MIME types: image/jpeg, image/png, image/webp, image/gif. Default max size: 25MB unless UPLOAD_MAX_BYTES is configured.'
      }
    }
  },
  MultipartDocumentRequest: {
    type: 'object',
    required: ['document'],
    properties: {
      document: {
        type: 'string',
        format: 'binary',
        description: 'Multipart field name: document. Allowed MIME types: application/pdf, application/msword, application/vnd.openxmlformats-officedocument.wordprocessingml.document. Default max size: 25MB unless UPLOAD_MAX_BYTES is configured.'
      }
    }
  }
};

const schemaExamples = {
  RegisterRequest: {
    name: 'Ghani Reader',
    email: 'user@example.com',
    password: 'StrongPass123!'
  },
  LoginRequest: {
    email: 'user@example.com',
    password: 'StrongPass123!'
  },
  GoogleLoginRequest: {
    credential: '<GOOGLE_ID_TOKEN>'
  },
  OrderCreateRequest: {
    items: [
      { book: '66b4f5a2a44d2c0012a9c101', quantity: 2 }
    ],
    shippingAddress: {
      fullName: 'Ghani Khan',
      addressLine1: '12 MG Road',
      addressLine2: 'Near Central Mall',
      city: 'Bengaluru',
      state: 'Karnataka',
      postalCode: '560001',
      country: 'India'
    },
    paymentMethod: 'UPI'
  },
  PaymentVerificationRequest: {
    utr: 'UPI1234567890'
  },
  StatusUpdateRequest: {
    status: 'Processing',
    reason: 'Status updated by admin'
  },
  RejectPaymentRequest: {
    reason: 'UTR could not be verified'
  },
  ContentUpdateRequest: {
    homeTitle: 'You write, we print.',
    homeSubtitle: 'Explore inspiring books.',
    publishTitle: 'Publish Your Book With Us',
    packagesJson: '[]'
  },
  UserUpdateRequest: {
    name: 'Ghani Khan',
    profilePicture: 'https://example.com/profile.jpg'
  },
  SavedAddressesRequest: {
    addresses: [{
      label: 'Home',
      fullName: 'Ghani Khan',
      addressLine1: '12 MG Road',
      addressLine2: 'Near Central Mall',
      city: 'Bengaluru',
      postalCode: '560001',
      country: 'India',
      phone: '9000000000',
      isDefault: true
    }]
  },
  AdminUserCreateRequest: {
    name: 'Created By Admin',
    email: 'created-by-admin@example.com',
    password: 'StrongPass123!',
    role: 'reader',
    isActive: true
  },
  WishlistRequest: {
    bookId: '66b4f5a2a44d2c0012a9c101'
  },
  AuthorBookCreateRequest: {
    title: 'My Publishing Journey',
    description: 'A draft manuscript prepared by the authenticated author.',
    category: '66b4f5a2a44d2c0012a9c102',
    mrp: 399,
    coverImage: 'https://example.com/cover.jpg',
    pages: 240,
    format: 'paperback'
  },
  AuthorBookUpdateRequest: {
    title: 'My Updated Publishing Journey',
    mrp: 449,
    pages: 260
  },
  AdminBookCreateRequest: {
    title: 'Enterprise Publishing Systems',
    description: 'A practical book about modern publishing operations.',
    category: '66b4f5a2a44d2c0012a9c102',
    author: '66b4f5a2a44d2c0012a9c103',
    mrp: 499,
    royaltyPercentage: 10,
    coverImage: 'https://example.com/cover.jpg',
    stock: 100,
    status: 'published',
    discountPrice: 399,
    isFeatured: true,
    isbn: '9781234567890',
    pages: 320,
    format: 'paperback'
  },
  AdminBookUpdateRequest: {
    mrp: 449,
    royaltyPercentage: 12,
    stock: 120,
    status: 'published',
    isBestseller: true
  },
  BookCreateRequest: {
    title: 'Enterprise Publishing Systems',
    description: 'A practical book about modern publishing operations.',
    category: '66b4f5a2a44d2c0012a9c102',
    mrp: 499
  },
  BookUpdateRequest: {
    mrp: 449,
    stock: 120
  },
  BookSubmissionRequest: {
    fileUrl: 'https://res.cloudinary.com/demo/raw/upload/manuscript.pdf',
    packageId: '66b4f5a2a44d2c0012a9c104',
    genre: 'Business',
    wordCount: 52000
  },
  EditorialReasonRequest: {
    reason: 'Please upload a higher-resolution cover image.'
  },
  EditorialNotesRequest: {
    notes: 'Approved after editorial review.'
  },
  AuthorAccessPlanRequest: {
    name: 'Author Dashboard Access',
    description: 'One-time author dashboard operational access plan',
    amount: 4999,
    currency: 'INR',
    status: 'ACTIVE'
  },
  AuthorAccessGrantRequest: {
    userId: '66b4f5a2a44d2c0012a9c105',
    reason: 'Manual access approved by operations.'
  },
  AuthorAccessReasonRequest: {
    reason: 'Administrative entitlement update.'
  },
  SettlementPreviewRequest: {
    authorId: '66b4f5a2a44d2c0012a9c105',
    from: '2026-08-01T00:00:00.000Z',
    to: '2026-08-31T23:59:59.999Z'
  },
  SettlementCreateRequest: {
    authorId: '66b4f5a2a44d2c0012a9c105',
    periodStart: '2026-08-01T00:00:00.000Z',
    periodEnd: '2026-08-31T23:59:59.999Z'
  },
  SettlementMarkPaidRequest: {
    paymentMethod: 'MANUAL_BANK_TRANSFER',
    transactionReference: 'BANK-UTR-123456789',
    paidAt: '2026-09-02T10:30:00.000Z',
    notes: 'Paid through manual bank transfer.'
  },
  SettlementCancelRequest: {
    reason: 'Incorrect settlement period selected.'
  },
  CategoryCreateRequest: {
    name: 'Business Books',
    description: 'Books for founders, operators, and enterprise teams.',
    shortDescription: 'Business and operations titles.',
    featured: true,
    sortOrder: 10,
    seoTitle: 'Business Books',
    seoDescription: 'Business books from Harglim Publishers.'
  },
  CategoryUpdateRequest: {
    description: 'Updated category description.',
    featured: false,
    sortOrder: 20
  },
  CategoryStatusRequest: {
    active: false
  },
  RefreshTokenRequest: {
    type: 'object',
    properties: {
      refreshToken: { type: 'string', description: 'Opaque refresh token issued by login/register/reset-password.' }
    }
  },
  LogoutRequest: {
    type: 'object',
    properties: {
      refreshToken: { type: 'string', description: 'Refresh token to revoke. Optional when bearer token is supplied.' },
      all: { type: 'boolean', default: false, description: 'Revoke all active sessions for the authenticated user.' }
    }
  },
  ResetPasswordRequest: {
    type: 'object',
    required: ['password'],
    properties: { password: { type: 'string', minLength: 6 } }
  },
  ChangePasswordRequest: {
    type: 'object',
    required: ['currentPassword', 'password'],
    properties: {
      currentPassword: { type: 'string', minLength: 6 },
      password: { type: 'string', minLength: 6 }
    }
  },  ForgotPasswordRequest: {
    type: 'object',
    required: ['email'],
    properties: { email: { type: 'string', format: 'email' } }
  },
  PasswordResetRequest: {
    type: 'object',
    required: ['password'],
    properties: { password: { type: 'string', minLength: 6 } }
  },
  AuthorApplicationRequest: {
    type: 'object',
    properties: {
      penName: { type: 'string' },
      fullName: { type: 'string', description: 'Optional contact name; defaults to the authenticated account name.' },
      email: { type: 'string', format: 'email', description: 'Optional contact email; defaults to the authenticated account email.' },
      phone: { type: 'string' },
      bio: { type: 'string' },
      portfolioUrl: { type: 'string', format: 'uri' },
      experience: { type: 'string' }
    }
  },
  AuthorApplicationStatusRequest: {
    type: 'object',
    required: ['status'],
    properties: { status: { type: 'string', enum: ['approved', 'rejected'] } }
  },
  ReviewRequest: {
    type: 'object',
    properties: { book: { type: 'string' }, rating: { type: 'integer', minimum: 1, maximum: 5 }, comment: { type: 'string' } }
  },
  ReviewCreateRequest: {
    type: 'object',
    required: ['book', 'rating', 'comment'],
    properties: { book: { type: 'string' }, rating: { type: 'integer', minimum: 1, maximum: 5 }, comment: { type: 'string' } }
  },
  ReviewUpdateRequest: {
    type: 'object',
    properties: { rating: { type: 'integer', minimum: 1, maximum: 5 }, comment: { type: 'string' } }
  },
  ReviewModerationRequest: {
    type: 'object',
    required: ['status'],
    properties: { status: { type: 'string', enum: ['approved', 'pending', 'rejected'] } }
  },
  ContentUpdateRequest: {
    type: 'object',
    properties: {
      hero: { type: 'object', additionalProperties: true },
      about: { type: 'object', additionalProperties: true },
      contact: { type: 'object', additionalProperties: true },
      faq: { type: 'array', items: { type: 'object', additionalProperties: true } },
      footer: { type: 'object', additionalProperties: true },
      socialLinks: { type: 'object', additionalProperties: true },
      seo: { type: 'object', additionalProperties: true },
      announcements: { type: 'array', items: { type: 'object', additionalProperties: true } },
      siteSettings: { type: 'object', additionalProperties: true },
      homeTitle: { type: 'string' },
      homeSubtitle: { type: 'string' },
      publishTitle: { type: 'string' },
      publishSubtitle: { type: 'string' },
      packagesJson: { type: 'string' },
      authorGuidelinesText: { type: 'string' },
      royaltySummary: { type: 'string' },
      aboutTitle: { type: 'string', description: 'Compatibility alias for about.title.' },
      aboutSubtitle: { type: 'string', description: 'Compatibility alias for about.subtitle.' },
      aboutStory: { type: 'string', description: 'Compatibility alias for about.body.' },
      aboutMission: { type: 'string', description: 'Compatibility alias for about.mission.' },
      aboutVision: { type: 'string', description: 'Compatibility alias for about.vision.' },
      contactEmail: { type: 'string', description: 'Compatibility alias for contact.email.' },
      contactPhone: { type: 'string', description: 'Compatibility alias for contact.phone.' },
      contactAddress: { type: 'string', description: 'Compatibility alias for contact.address.' },
      contactHours: { type: 'string', description: 'Compatibility alias for contact.hours.' },
      faqsJson: { type: 'string', description: 'JSON-string compatibility alias for faq.' }
    }
  },
  AdminUserUpdateRequest: {
    type: 'object',
    properties: {
      role: { type: 'string', enum: ['user', 'visitor', 'reader', 'author', 'admin'], description: 'user is normalized to reader.' },
      isActive: { type: 'boolean' },
      status: { type: 'string', enum: ['Active', 'Suspended'], description: 'Frontend compatibility alias for isActive.' }
    }
  },
  UserRoleRequest: {
    type: 'object',
    required: ['role'],
    properties: { role: { type: 'string', enum: ['user', 'visitor', 'reader', 'author', 'admin'], description: 'user is normalized to reader for frontend compatibility.' } }
  },
  UserStatusRequest: {
    type: 'object',
    required: ['isActive'],
    properties: { isActive: { type: 'boolean' } }
  },
  AdminRoleUpdateRequest: {
    type: 'object',
    required: ['role'],
    properties: { role: { type: 'string', enum: ['user', 'visitor', 'reader', 'author', 'admin'], description: 'user is normalized to reader for frontend compatibility.' } }
  },
  AdminUserStatusRequest: {
    type: 'object',
    required: ['isActive'],
    properties: { isActive: { type: 'boolean' } }
  },
  AdminPasswordResetRequest: {
    type: 'object',
    required: ['password'],
    properties: { password: { type: 'string', minLength: 6 } }
  },
  PublishPackageCreateRequest: {
    name: 'Professional Publishing',
    description: 'Editing, cover design and publishing support.',
    price: 15000,
    features: ['Editorial review', 'Cover design', 'ISBN support'],
    isActive: true
  },
  PublishPackageUpdateRequest: {
    price: 17500,
    features: ['Editorial review', 'Cover design', 'ISBN support', 'Marketing consultation'],
    isActive: true
  },
  PublishRequestCreate: {
    title: 'My Manuscript',
    genre: 'Business',
    wordCount: 65000,
    packageId: '66b4f5a2a44d2c0012a9c104',
    fileUrl: 'https://res.cloudinary.com/demo/raw/upload/manuscript.pdf'
  },
  CourierAssignRequest: {
    provider: 'manual',
    serviceName: 'Manual Courier',
    trackingNumber: 'MAN-123456',
    trackingUrl: '/track/MAN-123456',
    estimatedDelivery: '2026-07-15T10:00:00.000Z'
  },
  PaymentActionRequest: {
    reason: 'Approved after manual verification',
    metadata: { source: 'admin-dashboard' }
  },
  QRRegenerateRequest: {
    force: true,
    reason: 'Customer requested a fresh QR'
  },
  NotificationRetryRequest: {
    reason: 'Retry after provider recovery',
    force: false
  },
  ShipmentCancelRequest: {
    reason: 'Customer cancelled before dispatch'
  }
};

function toOperationId(endpoint) {
  return `${endpoint.method.toLowerCase()}_${endpoint.path.replace(/[^a-zA-Z0-9]+/g, '_').replace(/^_|_$/g, '')}`;
}

function parameterFor(name) {
  return {
    name,
    in: 'path',
    required: true,
    schema: { type: 'string' }
  };
}

function queryFor(name) {
  const querySchemas = {
    page: { type: 'integer', minimum: 1, default: 1 },
    limit: { type: 'integer', minimum: 1, maximum: 100, default: 10 },
    minPrice: { type: 'number', minimum: 0 },
    maxPrice: { type: 'number', minimum: 0 },
    featured: { type: 'boolean' },
    active: { type: 'boolean' },
    bestseller: { type: 'boolean' },
    newRelease: { type: 'boolean' },
    threshold: { type: 'integer', minimum: 0 },
    from: { type: 'string', format: 'date-time' },
    to: { type: 'string', format: 'date-time' },
    period: { type: 'string', enum: ['daily', 'weekly', 'monthly', 'yearly'] },
    status: { type: 'string' },
    sort: { type: 'string' }
  };

  return {
    name,
    in: 'query',
    required: false,
    schema: querySchemas[name] || { type: 'string' }
  };
}

function authHeaderFor() {
  return [];
}

function successExampleFor(endpoint) {
  return endpointExamples[endpoint.tag] || successExample;
}

function requestBodyFor(endpoint) {
  if (!endpoint.body) return undefined;
  const isMultipart = endpoint.body.startsWith('Multipart');
  const optionalBodies = new Set([
    'PaymentActionRequest',
    'QRRegenerateRequest',
    'NotificationRetryRequest',
    'ShipmentCancelRequest'
  ]);
  return {
    required: !endpoint.body.includes('Update') && !optionalBodies.has(endpoint.body),
    content: {
      [isMultipart ? 'multipart/form-data' : 'application/json']: {
        schema: { $ref: `#/components/schemas/${endpoint.body}` },
        ...(schemaExamples[endpoint.body] ? {
          examples: {
            default: {
              summary: `${endpoint.body} example`,
              value: schemaExamples[endpoint.body]
            }
          }
        } : {})
      }
    }
  };
}

function securityFor(endpoint) {
  if (endpoint.auth === 'Public/Bearer') return [{}, { bearerAuth: [] }];
  return endpoint.auth === 'Public' ? [] : [{ bearerAuth: [] }];
}

const ref = (name) => ({ $ref: `#/components/schemas/${name}` });
const arrayOf = (name) => ({ type: 'array', items: ref(name) });
schemas.PublicBook = {
  type: 'object',
  additionalProperties: false,
  properties: {
    ...Object.fromEntries(Object.entries(schemas.Book.properties).filter(([field]) => PUBLIC_BOOK_FIELDS.split(' ').includes(field))),
    mrp: { type: 'number' },
    author: { oneOf: [{ type: 'string' }, ref('PublicAuthor'), { type: 'null' }] },
    category: { oneOf: [{ type: 'string' }, ref('Category'), { type: 'null' }] }
  }
};
schemas.CookieSession = {
  type: 'object',
  additionalProperties: false,
  required: ['user', 'refreshTokenExpiresAt'],
  properties: { user: ref('User'), refreshTokenExpiresAt: { type: 'string', format: 'date-time' } }
};
schemas.InvitedAuthor = {
  type: 'object',
  properties: {
    ...schemas.User.properties,
    reused: { type: 'boolean' },
    invited: { type: 'boolean' },
    emailSent: { type: 'boolean', description: 'Provider accepted delivery or confirmed it. Use emailDeliveryStatus for the latest state.' },
    emailDeliveryStatus: { type: 'string', enum: ['queued', 'accepted', 'delivered', 'failed', 'unconfirmed', 'superseded', 'untracked'] }
  }
};
const authSession = { oneOf: [ref('AuthCredentials'), ref('CookieSession')] };
const bookEnvelopeData = { type: 'object', required: ['book'], properties: { book: ref('Book') } };
const envelope = (data, paginated = false) => ({
  type: 'object', required: ['success', 'data', ...(paginated ? ['pagination'] : [])],
  properties: { success: { type: 'boolean', const: true }, data, ...(paginated && { pagination: ref('Pagination') }) }
});

const successContracts = {
  'authController.forgotPassword': [200, { type: 'object', required: ['message'], properties: { message: { type: 'string' } } }],
  'authController.registerUser': [201, authSession],
  'authController.loginUser': [200, authSession],
  'authController.googleLogin': [200, authSession],
  'authController.refreshToken': [200, authSession],
  'authController.resetPassword': [200, authSession],
  'authController.changePassword': [200, authSession],
  'orderController.createOrder': [201, {
    type: 'object', required: ['order', 'payment'],
    properties: { order: ref('Order'), payment: { type: 'object', required: ['amount'],
      properties: { upiUrl: { type: 'string' }, qrCodeDataUrl: { type: 'string' }, amount: { type: 'number', description: 'INR' } } } }
  }],
  'orderController.getOrder': [200, ref('Order')],
  'authorController.getAuthors': [200, arrayOf('PublicAuthor'), true],
  'authorController.getAuthorById': [200, ref('PublicAuthor')],
  'userController.getUserLibrary': [200, arrayOf('Book'), true],
  'userController.getUserWishlist': [200, arrayOf('Book'), true],
  'adminOperationsController.runtimeMetricsSnapshot': [200, ref('RuntimeMetrics')],
  'adminShipmentController.listCouriers': [200, arrayOf('CourierCapability')],
  'publishingTermsController.getCurrentTerms': [200, ref('PublishingTermsConfiguration')],
  'publishingTermsController.getMyTermsStatus': [200, ref('PublishingTermsStatus')],
  'publishingTermsController.acceptCurrentTerms': [201, ref('PublishingTermsAcceptance')],
  'manualRoyaltyController.createStatement': [201, ref('ManualRoyaltyStatement')],
  'manualRoyaltyController.listAdminStatements': [200, arrayOf('ManualRoyaltyStatement'), true],
  'manualRoyaltyController.getAdminStatement': [200, ref('ManualRoyaltyStatement')],
  'manualRoyaltyController.voidStatement': [200, ref('ManualRoyaltyStatement')],
  'manualRoyaltyController.listMyStatements': [200, arrayOf('ManualRoyaltyStatement'), true],
  'bookController.getBooks': [200, arrayOf('PublicBook'), true],
  'bookController.getBookBySlug': [200, ref('PublicBook')],
  'bookController.getRelatedBooks': [200, arrayOf('PublicBook')],
  'bookController.searchBooks': [200, arrayOf('PublicBook'), true],
  'categoryController.getCategoryBooks': [200, arrayOf('PublicBook'), true],
  'authorController.getAuthorBooks': [200, arrayOf('PublicBook'), true],
  'publishController.getPublishPackages': [200, arrayOf('PublishPackage'), true],
  'adminController.createUser': [201, ref('InvitedAuthor')],
  'adminController.getUser': [200, ref('InvitedAuthor')],
  'adminController.resendAuthorInvite': [200, ref('InvitedAuthor')],
  'authorBookController.getMyBooks': [200, arrayOf('Book'), true],
  'authorBookController.createBookDraft': [201, bookEnvelopeData],
  'authorBookController.updateBookDraft': [200, bookEnvelopeData],
  'authorBookController.getMyBookDetail': [200, { ...bookEnvelopeData, properties: { ...bookEnvelopeData.properties,
    publishingStatus: { type: 'string' }, latestPublishRequest: { type: ['object', 'null'] } } }],
  'adminController.listBooks': [200, arrayOf('Book'), true],
  'adminController.createBook': [201, ref('Book')],
  'adminController.getBook': [200, ref('Book')],
  'adminController.updateBook': [200, ref('Book')],
};

function buildOpenApiSpec() {
  const paths = {};

  for (const endpoint of endpointInventory) {
    paths[endpoint.path] = paths[endpoint.path] || {};
    const body = requestBodyFor(endpoint);
    const responses = {
      200: {
        description: 'Successful response.',
        content: { 'application/json': { schema: { $ref: '#/components/schemas/ApiSuccess' }, examples: { success: { value: successExampleFor(endpoint) } } } }
      },
      201: {
        description: 'Created successfully where applicable.',
        content: { 'application/json': { schema: { $ref: '#/components/schemas/ApiSuccess' }, examples: { created: { value: successExampleFor(endpoint) } } } }
      },
      400: { $ref: '#/components/responses/BadRequest' },
      401: { $ref: '#/components/responses/Unauthorized' },
      403: { $ref: '#/components/responses/Forbidden' },
      404: { $ref: '#/components/responses/NotFound' },
      429: { $ref: '#/components/responses/RateLimited' },
      500: { $ref: '#/components/responses/InternalServerError' }
    };

    const contract = successContracts[endpoint.controller];
    if (contract) {
      const [status, data, paginated] = contract;
      delete responses[200];
      delete responses[201];
      responses[status] = {
        description: 'Successful response.',
        content: { 'application/json': { schema: envelope(data, paginated) } }
      };
    }

    const termsSubmission = endpoint.controller === 'authorBookController.submitBookForReview'
      || endpoint.controller === 'publishController.createPublishRequest';
    const manualCreate = endpoint.controller === 'manualRoyaltyController.createStatement';
    const checkout = endpoint.controller === 'orderController.createOrder';
    const createUser = endpoint.controller === 'adminController.createUser';
    if (createUser) responses[200] = {
      description: 'Existing author reused.',
      content: { 'application/json': { schema: envelope(ref('InvitedAuthor')) } }
    };
    const privateCollection = ['userController.getUserLibrary', 'userController.getUserWishlist'].includes(endpoint.controller);
    const upload = endpoint.body?.startsWith('Multipart');
    if (upload) {
      responses[413] = { description: 'File exceeds the configured upload limit.', content: { 'application/json': { schema: ref('ApiError') } } };
      responses[502] = { description: 'Upload provider rejected the request.', content: { 'application/json': { schema: ref('ApiError') } } };
      responses[504] = { description: 'Upload provider timed out.', content: { 'application/json': { schema: ref('ApiError') } } };
    }
    if (upload || endpoint.path === '/health/ready' || endpoint.path.includes('/publishing-terms') || termsSubmission) {
      responses[503] = { $ref: '#/components/responses/ServiceUnavailable' };
    }
    if (endpoint.tag === 'Admin Categories'
      || endpoint.path.includes('/operations/payments')
      || endpoint.path.endsWith('/publishing-terms/accept') || termsSubmission || manualCreate || checkout
      || createUser || endpoint.controller === 'adminController.resendAuthorInvite') {
      responses[409] = { $ref: '#/components/responses/Conflict' };
    }

    paths[endpoint.path][endpoint.method.toLowerCase()] = {
      tags: [endpoint.tag],
      summary: endpoint.summary,
      description: `${endpoint.summary}. Controller: ${endpoint.controller}. Authentication: ${endpoint.auth}. API routes are rate limited and return standard error envelopes. ${endpoint.notes || ''}`.trim(),
      operationId: toOperationId(endpoint),
      security: securityFor(endpoint),
      parameters: [
        ...authHeaderFor(endpoint),
        ...(endpoint.path.startsWith('/api/auth/') ? [{ in: 'header', name: 'X-Auth-Mode', required: false,
          schema: { type: 'string', enum: ['cookie'] },
          description: 'Opt in to secure session cookies when enabled. Send browser credentials and an allowed Origin on writes.' }] : []),
        ...(endpoint.params || []).map(parameterFor),
        ...(endpoint.query || []).map(name => endpoint.controller === 'manualRoyaltyController.listAdminStatements' && name === 'status'
          ? { ...queryFor(name), schema: { type: 'string', enum: ['RECORDED', 'VOID'] } }
          : privateCollection && name === 'limit'
            ? { ...queryFor(name), schema: { ...queryFor(name).schema, default: 100 } }
            : privateCollection && name === 'sort'
              ? { ...queryFor(name), schema: { type: 'string', enum: ['newest', 'oldest', 'title', '-title'], default: 'newest' } }
              : privateCollection && name === 'format'
                ? { ...queryFor(name), schema: { type: 'string', enum: ['digital', 'ebook', 'audiobook', 'paperback', 'hardcover'] } }
                : queryFor(name)),
        ...(manualCreate || checkout ? [{ in: 'header', name: 'Idempotency-Key', required: false,
          schema: { type: 'string', pattern: '^[A-Za-z0-9._:-]{1,128}$' },
          description: 'Reuse the same key and request body to retry for the same authenticated account. A different body returns 409.' }] : [])
      ],
      ...(body ? { requestBody: body } : {}),
      responses
    };
  }

  return {
    openapi: '3.1.0',
    info: {
      title: 'HM Backend API',
      version: '1.0.0',
      description: 'Production API documentation generated from the Express route inventory.'
    },
    servers: [
      { url: 'http://localhost:5000', description: 'Development' },
      { url: 'https://harglimpublish-backend.onrender.com', description: 'Production' }
    ],
    tags: [...new Set(endpointInventory.map((endpoint) => endpoint.tag))].map((name) => ({ name })),
    paths,
    components: {
      securitySchemes: {
        bearerAuth: {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'JWT'
        }
      },
      schemas,
      responses: {
        BadRequest: { description: 'Invalid input or business rule failure.', content: { 'application/json': { schema: { $ref: '#/components/schemas/ApiError' }, examples: { error: { value: errorExample } } } } },
        Unauthorized: { description: 'Missing or invalid bearer token.', content: { 'application/json': { schema: { $ref: '#/components/schemas/ApiError' } } } },
        Forbidden: { description: 'Authenticated user does not have the required role.', content: { 'application/json': { schema: { $ref: '#/components/schemas/ApiError' } } } },
        NotFound: { description: 'Resource or route not found.', content: { 'application/json': { schema: { $ref: '#/components/schemas/ApiError' } } } },
        Conflict: { description: 'Duplicate resource or state conflict.', content: { 'application/json': { schema: { $ref: '#/components/schemas/ApiError' }, examples: { duplicate: { value: { success: false, message: 'Resource already exists' } } } } } },
        PayloadTooLarge: { description: 'Request body or upload exceeds configured size limits.', content: { 'application/json': { schema: { $ref: '#/components/schemas/ApiError' }, examples: { tooLarge: { value: { success: false, message: 'File too large' } } } } } },
        UnsupportedMediaType: { description: 'Unsupported upload MIME type or file extension.', content: { 'application/json': { schema: { $ref: '#/components/schemas/ApiError' }, examples: { unsupported: { value: { success: false, message: 'Unsupported file type' } } } } } },
        UnprocessableEntity: { description: 'Validation passed transport parsing but failed business validation.', content: { 'application/json': { schema: { $ref: '#/components/schemas/ApiError' } } } },
        RateLimited: {
          description: 'Rate limit exceeded.',
          headers: {
            RateLimit: { schema: { type: 'string' }, description: 'Standard rate limit policy header.' },
            'Retry-After': { schema: { type: 'integer' }, description: 'Seconds until the current rate-limit window ends.' },
            'RateLimit-Policy': { schema: { type: 'string' }, description: 'Configured rate-limit policy.' }
          },
          content: { 'application/json': { schema: { $ref: '#/components/schemas/ApiError' }, examples: { rateLimited: { value: { success: false, message: 'Too many requests from this IP, please try again later.' } } } } }
        },
        ServiceUnavailable: { description: 'Required runtime dependency is unavailable or not configured.', content: { 'application/json': { schema: { $ref: '#/components/schemas/ApiError' } } } },
        InternalServerError: { description: 'Unexpected server error.', content: { 'application/json': { schema: { $ref: '#/components/schemas/ApiError' } } } }
      }
    },
    security: [{ bearerAuth: [] }],
    'x-event-catalog': EVENT_CATALOG
  };
}

module.exports = { buildOpenApiSpec, schemas };
