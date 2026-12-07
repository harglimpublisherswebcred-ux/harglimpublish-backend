process.env.JWT_SECRET = 'test_secret';
process.env.NODE_ENV = 'test';
process.env.CLOUDINARY_CLOUD_NAME = 'profile-test';
process.env.RATE_LIMIT_MAX = '1000';

const authorProfileImage = 'https://res.cloudinary.com/profile-test/image/upload/v1/harglim/images/author.jpg';

const request = require('supertest');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const app = require('../server');
const User = require('../src/models/User');
const Book = require('../src/models/Book');
const Category = require('../src/models/Category');
const Order = require('../src/models/Order');
const Invoice = require('../src/models/Invoice');
const Notification = require('../src/models/Notification');
const Review = require('../src/models/Review');
const AuthorApplication = require('../src/models/AuthorApplication');
const PublishPackage = require('../src/models/PublishPackage');
const PublishRequest = require('../src/models/PublishRequest');
const Content = require('../src/models/Content');
const ContactRequest = require('../src/models/ContactRequest');
const ManualRoyaltyStatement = require('../src/models/ManualRoyaltyStatement');

jest.setTimeout(600000);
process.env.MONGOMS_DOWNLOAD_DIR = 'node_modules/.cache/mongodb-binaries';

let mongoServer;
let reader;
let admin;
let author;
let book;
let order;
let invoice;
let notification;
let readerToken;
let adminToken;
let authorToken;

const tokenFor = (user) => jwt.sign({ id: user._id }, process.env.JWT_SECRET);

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create({ instance: { launchTimeout: 60000 } });
  await mongoose.connect(mongoServer.getUri());
});

afterAll(async () => {
  await mongoose.disconnect();
  if (mongoServer) await mongoServer.stop();
});

beforeEach(async () => {
  await Promise.all([User.deleteMany({}), Book.deleteMany({}), Category.deleteMany({}), Order.deleteMany({}), Invoice.deleteMany({}), Notification.deleteMany({}), Review.deleteMany({}), AuthorApplication.deleteMany({}), PublishPackage.deleteMany({}), PublishRequest.deleteMany({}), Content.deleteMany({}), ContactRequest.deleteMany({}), ManualRoyaltyStatement.deleteMany({})]);
  admin = await User.create({ name: 'Admin', email: 'admin12@example.com', password: 'password123', role: 'admin' });
  reader = await User.create({ name: 'Reader', email: 'reader12@example.com', password: 'password123', role: 'reader' });
  author = await User.create({ name: 'Author', email: 'author12@example.com', password: 'password123', role: 'author' });
  const category = await Category.create({ name: 'Sprint 12', slug: 'sprint-12' });
  book = await Book.create({ title: 'Sprint 12 Book', slug: 'sprint-12-book', description: 'Book', author: author._id, category: category._id, price: 100, status: 'published' });
  order = await Order.create({ orderNumber: 'HM-S12-1', user: reader._id, items: [{ book: book._id, quantity: 1, price: 100 }], shippingAddress: { fullName: 'Reader', addressLine1: 'A', city: 'B', postalCode: '1', country: 'IN' }, subtotal: 100, tax: 0, shippingPrice: 0, totalPrice: 100 });
  invoice = await Invoice.create({ invoiceNumber: 'INV-S12-1', order: order._id, payment: new mongoose.Types.ObjectId(), customer: reader._id, items: [{ book: book._id, title: book.title, quantity: 1, unitPrice: 100, lineTotal: 100 }], subtotal: 100, taxTotal: 0, discountTotal: 0, shippingTotal: 0, total: 100, document: { fileName: 'invoice.pdf', data: Buffer.from('pdf') } });
  notification = await Notification.create({ idempotencyKey: 's12-notification', user: reader._id, eventType: 'InvoiceGenerated', channel: 'IN_APP', subject: 'Invoice', body: 'Invoice ready', status: 'SENT' });
  readerToken = tokenFor(reader);
  adminToken = tokenFor(admin);
  authorToken = tokenFor(author);
});

test('supports author application frontend contract and admin approval promotes role', async () => {
  const missing = await request(app).get('/api/users/me/author-application').set('Authorization', `Bearer ${readerToken}`).expect(404);
  expect(missing.body.success).toBe(false);

  const created = await request(app).post('/api/author-applications').set('Authorization', `Bearer ${readerToken}`).send({
    penName: 'Reader Pen',
    fullName: 'Reader Contact',
    email: 'reader.contact@example.com',
    phone: '+91 98765 43210',
    portfolioUrl: 'https://example.com'
  }).expect(201);
  expect(created.body.application.status).toBe('pending');
  expect(created.body.application).toMatchObject({
    fullName: 'Reader Contact',
    email: 'reader.contact@example.com',
    phone: '+91 98765 43210'
  });

  const list = await request(app).get('/api/admin/author-applications?status=pending').set('Authorization', `Bearer ${adminToken}`).expect(200);
  expect(list.body.data).toHaveLength(1);
  await AuthorApplication.init();
  const search = await request(app).get('/api/admin/author-applications?search=Contact&limit=1')
    .set('Authorization', `Bearer ${adminToken}`).expect(200);
  expect(search.body.data[0]._id).toBe(created.body.application._id);
  expect(search.body.pagination).toMatchObject({ page: 1, limit: 1, total: 1 });

  await request(app).put(`/api/admin/author-applications/${created.body.application._id}/status`).set('Authorization', `Bearer ${adminToken}`).send({ status: 'approved' }).expect(200);
  expect((await User.findById(reader._id)).role).toBe('author');
});

test('author application contact identity falls back to the authenticated account', async () => {
  const created = await request(app)
    .post('/api/author-applications')
    .set('Authorization', `Bearer ${readerToken}`)
    .send({ penName: 'Reader Pen' })
    .expect(201);

  expect(created.body.application).toMatchObject({
    fullName: reader.name,
    email: reader.email
  });
});

test('supports author application /me compatibility alias', async () => {
  await AuthorApplication.create({
    user: reader._id,
    penName: 'Reader Alias',
    status: 'pending'
  });

  const response = await request(app)
    .get('/api/author-applications/me')
    .set('Authorization', `Bearer ${readerToken}`)
    .expect(200);

  expect(response.body.success).toBe(true);
  expect(response.body.application.status).toBe('pending');
});

test('rejecting an author application rolls an author user back to reader', async () => {
  const application = await AuthorApplication.create({
    user: author._id,
    penName: 'Rejected Author',
    status: 'approved'
  });

  const rejected = await request(app)
    .put(`/api/admin/author-applications/${application._id}/status`)
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ status: 'rejected' })
    .expect(200);

  expect(rejected.body.success).toBe(true);
  expect(rejected.body.data.status).toBe('rejected');
  expect(rejected.body.data.user.role).toBe('reader');
  expect((await User.findById(author._id)).role).toBe('reader');
});

test('supports customer order, invoice, and notification account APIs', async () => {
  const orderRes = await request(app).get(`/api/orders/${order._id}`).set('Authorization', `Bearer ${readerToken}`).expect(200);
  expect(orderRes.body.data.orderNumber).toBe('HM-S12-1');

  const invoices = await request(app).get('/api/users/me/invoices').set('Authorization', `Bearer ${readerToken}`).expect(200);
  expect(invoices.body.data[0].invoiceNumber).toBe(invoice.invoiceNumber);

  await request(app).get(`/api/users/me/invoices/${invoice._id}/download`).set('Authorization', `Bearer ${readerToken}`).expect(200);

  const notifications = await request(app).get('/api/users/me/notifications').set('Authorization', `Bearer ${readerToken}`).expect(200);
  expect(notifications.body.data[0].notificationId).toBe(notification.notificationId);

  const read = await request(app).patch(`/api/users/me/notifications/${notification._id}/read`).set('Authorization', `Bearer ${readerToken}`).expect(200);
  expect(read.body.data.readAt).toBeTruthy();
});

test('supports review lifecycle and admin moderation', async () => {
  const created = await request(app).post('/api/reviews').set('Authorization', `Bearer ${readerToken}`).send({ book: book._id, rating: 5, comment: 'Great' }).expect(201);
  expect(created.body.data.rating).toBe(5);

  await request(app).put(`/api/reviews/${created.body.data._id}`).set('Authorization', `Bearer ${readerToken}`).send({ rating: 4, comment: 'Still good' }).expect(200);

  const reviews = await request(app).get('/api/admin/reviews').set('Authorization', `Bearer ${adminToken}`).expect(200);
  expect(reviews.body.pagination.total).toBe(1);

  await request(app).patch(`/api/admin/reviews/${created.body.data._id}/status`).set('Authorization', `Bearer ${adminToken}`).send({ status: 'rejected' }).expect(200);
  expect((await Review.findById(created.body.data._id)).status).toBe('rejected');
});

test('supports auth hardening and admin user management', async () => {
  const refresh = await request(app).post('/api/auth/refresh').set('Authorization', `Bearer ${readerToken}`).expect(200);
  expect(refresh.body.data.token).toBeTruthy();

  const forgot = await request(app).post('/api/auth/forgot-password').send({ email: reader.email }).expect(200);
  expect(forgot.body.data.resetToken).toBeTruthy();

  await request(app).post(`/api/auth/reset-password/${forgot.body.data.resetToken}`).send({ password: 'newpass123' }).expect(200);

  const users = await request(app).get('/api/admin/users').set('Authorization', `Bearer ${adminToken}`).expect(200);
  expect(users.body.pagination.total).toBeGreaterThanOrEqual(3);

  const createdUser = await request(app)
    .post('/api/admin/users')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({
      name: 'Created By Admin',
      email: 'created-by-admin@example.com',
      password: 'created123',
      role: 'user',
      status: 'Active'
    })
    .expect(201);

  expect(createdUser.body.success).toBe(true);
  expect(createdUser.body.data.email).toBe('created-by-admin@example.com');
  expect(createdUser.body.data.role).toBe('reader');
  expect(createdUser.body.data.isActive).toBe(true);
  expect(createdUser.body.data.password).toBeUndefined();

  await request(app)
    .post('/api/admin/users')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({
      name: 'Duplicate User',
      email: 'created-by-admin@example.com',
      password: 'created123'
    })
    .expect(409);

  await request(app)
    .post('/api/admin/users')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({
      name: 'Invalid Email User',
      email: 'invalid-email',
      password: 'created123'
    })
    .expect(400);

  await request(app).put(`/api/admin/users/${reader._id}/role`).set('Authorization', `Bearer ${adminToken}`).send({ role: 'author' }).expect(200);
  await request(app).patch(`/api/admin/users/${reader._id}/status`).set('Authorization', `Bearer ${adminToken}`).send({ isActive: false }).expect(200);
  await request(app).post(`/api/admin/users/${reader._id}/reset-password`).set('Authorization', `Bearer ${adminToken}`).send({ password: 'admin123' }).expect(200);
  await request(app).delete(`/api/admin/users/${createdUser.body.data._id}`).set('Authorization', `Bearer ${adminToken}`).expect(200);
  await request(app).delete(`/api/admin/users/${admin._id}`).set('Authorization', `Bearer ${adminToken}`).expect(400);
  expect((await User.findById(reader._id)).isActive).toBe(false);
  expect((await User.findById(createdUser.body.data._id)).isActive).toBe(false);
});

test('supports CMS content frontend contract', async () => {
  const empty = await request(app).get('/api/content').expect(200);
  expect(empty.body.success).toBe(true);
  expect(empty.body.data.hero).toBeTruthy();
  expect(empty.body.homeTitle).toBeTruthy();

  const payload = {
    homeTitle: 'Frontend Home',
    homeSubtitle: 'Frontend Subtitle',
    hero: { title: 'Hero', subtitle: 'Sub', body: 'Body' },
    about: { title: 'About', body: 'About body' },
    contact: { email: 'support@example.com' },
    faq: [{ question: 'Q?', answer: 'A.' }],
    footer: { title: 'Footer' },
    socialLinks: { instagram: 'https://instagram.com/harglim' },
    seo: { title: 'SEO', description: 'SEO desc', keywords: ['books'] },
    announcements: [{ title: 'Launch', message: 'Live', active: true }],
    siteSettings: { siteName: 'Harglim', maintenanceMode: false },
    packagesJson: '[]',
    ignored: 'nope'
  };

  const updated = await request(app).put('/api/admin/content').set('Authorization', `Bearer ${adminToken}`).send(payload).expect(200);
  expect(updated.body.success).toBe(true);
  expect(updated.body.data.homeTitle).toBe('Frontend Home');
  expect(updated.body.data.ignored).toBeUndefined();

  const stored = await request(app).get('/api/content').expect(200);
  expect(stored.body.data.homeTitle).toBe('Frontend Home');

  const compatibility = await request(app)
    .put('/api/admin/content')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({
      contactPhone: '9876543210',
      contactHours: 'Monday-Friday, 9 AM-6 PM',
      aboutMission: 'Publish meaningful books.',
      aboutVision: 'Make publishing accessible.',
      faqsJson: JSON.stringify([{ question: 'How?', answer: 'Apply online.' }]),
      authorGuidelinesText: 'Submit an original manuscript.',
      royaltySummary: 'Royalties use purchase-time snapshots.'
    })
    .expect(200);

  expect(compatibility.body.data.contact).toMatchObject({
    email: 'support@example.com',
    phone: '9876543210',
    hours: 'Monday-Friday, 9 AM-6 PM'
  });
  expect(compatibility.body.data.about.mission).toBe('Publish meaningful books.');
  expect(compatibility.body.data.about.vision).toBe('Make publishing accessible.');
  expect(compatibility.body.data.faq[0].question).toBe('How?');
  expect(compatibility.body.data.contactPhone).toBe('9876543210');
  expect(compatibility.body.data.authorGuidelinesText).toBe('Submit an original manuscript.');

  await request(app)
    .put('/api/admin/content')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ faqsJson: 'not-json' })
    .expect(400);
});

test('supports public contact form endpoints', async () => {
  const payload = {
    name: 'Website Visitor',
    email: 'visitor@example.com',
    phone: '9876543210',
    subject: 'Publishing question',
    message: 'I want to publish my book.',
    page: '/contact'
  };

  const contact = await request(app)
    .post('/api/contact')
    .send(payload)
    .expect(201);

  expect(contact.body.success).toBe(true);
  expect(contact.body.data.email).toBe('visitor@example.com');
  expect(contact.body.data.status).toBe('NEW');

  const alias = await request(app)
    .post('/api/contact-requests')
    .send({ ...payload, email: 'alias@example.com' })
    .expect(201);

  expect(alias.body.data.email).toBe('alias@example.com');
  expect(await ContactRequest.countDocuments()).toBe(2);

  await request(app)
    .post('/api/contact')
    .send({ email: 'bad@example.com', message: 'Missing name' })
    .expect(400);
});

test('supports /api/users/me profile contract', async () => {
  const me = await request(app).get('/api/users/me').set('Authorization', `Bearer ${readerToken}`).expect(200);
  expect(me.body.success).toBe(true);
  expect(me.body.data.email).toBe(reader.email);
  expect(me.body.data.password).toBeUndefined();
});

test('supports cross-device saved delivery addresses', async () => {
  const saved = await request(app)
    .put('/api/users/me/addresses')
    .set('Authorization', `Bearer ${readerToken}`)
    .send({
      addresses: [
        {
          label: 'Home',
          fullName: 'Reader User',
          addressLine1: '12 MG Road',
          addressLine2: 'Near Central Mall',
          city: 'Bengaluru',
          postalCode: '560001',
          country: 'India',
          mobile: '9000000000'
        }
      ]
    })
    .expect(200);

  expect(saved.body.data).toHaveLength(1);
  expect(saved.body.data[0]).toMatchObject({ label: 'Home', phone: '9000000000', isDefault: true });

  const listed = await request(app)
    .get('/api/users/me/addresses')
    .set('Authorization', `Bearer ${readerToken}`)
    .expect(200);
  expect(listed.body.data[0].city).toBe('Bengaluru');

  await request(app)
    .put('/api/users/me/addresses')
    .set('Authorization', `Bearer ${readerToken}`)
    .send({ addresses: [{ fullName: 'Incomplete' }] })
    .expect(400);
});

test('supports current-user profile update compatibility aliases', async () => {
  const usersMe = await request(app)
    .put('/api/users/me')
    .set('Authorization', `Bearer ${readerToken}`)
    .send({ name: 'Reader Via Users Me', profilePicture: 'https://example.com/me.jpg' })
    .expect(200);

  expect(usersMe.body.data.name).toBe('Reader Via Users Me');
  expect(usersMe.body.data.profilePicture).toBe('https://example.com/me.jpg');

  const patched = await request(app)
    .patch('/api/users/me')
    .set('Authorization', `Bearer ${readerToken}`)
    .send({ name: 'Reader Via Patch' })
    .expect(200);

  expect(patched.body.data.name).toBe('Reader Via Patch');

  const authMe = await request(app)
    .put('/api/auth/me')
    .set('Authorization', `Bearer ${readerToken}`)
    .send({ name: 'Reader Via Auth Me' })
    .expect(200);

  expect(authMe.body.data.name).toBe('Reader Via Auth Me');
});

test('supports author profile and payout detail frontend contracts', async () => {
  const profile = await request(app)
    .put(`/api/authors/${author._id}`)
    .set('Authorization', `Bearer ${authorToken}`)
    .send({
      name: 'Updated Author',
      bio: 'Author biography for profile page',
      profileImage: authorProfileImage,
      email: 'changed@example.com'
    })
    .expect(200);

  expect(profile.body.success).toBe(true);
  expect(profile.body.data.name).toBe('Updated Author');
  expect(profile.body.data.bio).toBe('Author biography for profile page');
  expect(profile.body.data.profileImage).toBe(authorProfileImage);
  expect(profile.body.data.email).toBe(author.email);

  const directory = await request(app).get('/api/authors').expect(200);
  const publicProfile = await request(app).get(`/api/authors/${author._id}`).expect(200);
  const publicBook = await request(app).get(`/api/books/${book.slug}`).expect(200);
  for (const publicAuthor of [directory.body.data.find(entry => entry._id === String(author._id)),
    publicProfile.body.data, publicBook.body.data.author]) {
    expect(publicAuthor).toMatchObject({ _id: String(author._id), profilePicture: authorProfileImage });
    expect(publicAuthor.email).toBeUndefined();
  }

  const authors = await User.insertMany(Array.from({ length: 102 }, (_, i) => ({
    name: `Directory Fixture ${i}`,
    email: `directory-${i}@example.org`,
    role: 'author',
    isActive: i !== 101,
  })));
  const secondPage = await request(app)
    .get('/api/authors').query({ q: 'Directory Fixture', page: 2, limit: 100 }).expect(200);
  expect(secondPage.body.pagination).toEqual({ total: 101, page: 2, limit: 100, pages: 2 });
  expect(secondPage.body.data).toHaveLength(1);
  expect(secondPage.body.data[0]).toHaveProperty('bookCount', 0);
  await request(app).get(`/api/authors/${authors[101]._id}`).expect(404);
  const adminMatches = await request(app)
    .get('/api/admin/users').set('Authorization', `Bearer ${adminToken}`)
    .query({ role: 'author', search: 'Directory Fixture', page: 2, limit: 100 }).expect(200);
  expect(adminMatches.body.pagination).toEqual({ total: 102, page: 2, limit: 100, pages: 2 });
  expect(adminMatches.body.data).toHaveLength(2);

  const payout = await request(app)
    .put(`/api/authors/${author._id}/payment-details`)
    .set('Authorization', `Bearer ${authorToken}`)
    .send({
      paymentDetails: {
        accountHolderName: 'Updated Author',
        bankName: 'HDFC Bank',
        accountNumber: '50100492817263',
        ifscCode: 'hdfc0001234',
        upiId: 'author@upi'
      }
    })
    .expect(200);

  expect(payout.body.success).toBe(true);
  expect(payout.body.data.accountNumber).toBeUndefined();
  expect(payout.body.data.accountNumberMasked).toBe('**********7263');
  expect(payout.body.data.ifscCode).toBe('HDFC0001234');

  const payoutRead = await request(app)
    .get('/api/authors/me/payment-details')
    .set('Authorization', `Bearer ${authorToken}`)
    .expect(200);

  expect(payoutRead.body.data.accountNumber).toBeUndefined();
  expect(payoutRead.body.data.accountNumberMasked).toBe('**********7263');
  expect(payoutRead.body.data.upiId).toBe('author@upi');

  const denied = await request(app)
    .put(`/api/authors/${author._id}`)
    .set('Authorization', `Bearer ${readerToken}`)
    .send({ name: 'Bad Actor' })
    .expect(403);

  expect(denied.body.message).toBe('User role reader is not authorized to access this route');
});

test('public author APIs expose only public profile fields', async () => {
  author.royaltiesBalance = 9999;
  author.wishlist = [book._id];
  author.library = [book._id];
  await author.save();

  const detail = await request(app).get(`/api/authors/${author._id}`).expect(200);
  expect(detail.body.data).toMatchObject({
    _id: String(author._id),
    name: author.name
  });
  expect(detail.body.data.email).toBeUndefined();
  expect(detail.body.data.isActive).toBeUndefined();
  expect(detail.body.data.wishlist).toBeUndefined();
  expect(detail.body.data.library).toBeUndefined();
  expect(detail.body.data.royaltiesBalance).toBeUndefined();
});

test('public catalog hides commercial fields and malformed author ids return 404', async () => {
  book.royaltyPercentage = 20;
  book.reservedStock = 2;
  book.printingCost = 10;
  book.platformCharges = 5;
  book.deliveryCharges = 3;
  await book.save();

  const list = await request(app).get('/api/books').expect(200);
  const publicBook = list.body.data[0];
  expect(publicBook.royaltyPercentage).toBeUndefined();
  expect(publicBook.reservedStock).toBeUndefined();
  expect(publicBook.printingCost).toBeUndefined();
  expect(publicBook.platformCharges).toBeUndefined();
  expect(publicBook.deliveryCharges).toBeUndefined();

  await request(app).get('/api/authors/not-an-object-id').expect(404);
});

test('returns public published-book and active-author totals', async () => {
  await User.create({ name: 'Inactive Author', email: 'inactive-author@example.com', password: 'password123', role: 'author', isActive: false });
  await Book.create({
    title: 'Draft Stats Book', slug: 'draft-stats-book', description: 'Draft', author: author._id,
    category: book.category, mrp: 100, status: 'draft'
  });

  const response = await request(app).get('/api/stats/public').expect(200);
  expect(response.body).toEqual({ success: true, data: { booksCount: 1, authorsCount: 1 } });
});

test('persists the extended site-content contract and keeps admin image private', async () => {
  const pageSections = [{ title: 'Quality', body: 'Editorial care' }];
  const saved = await request(app)
    .put('/api/admin/content')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({
      announcementActive: true,
      announcementText: 'New releases available',
      homeHeroCtaText: 'Browse books',
      homeFeaturedTitle: 'Featured titles',
      contactSupportEmail: 'support@harglim.test',
      contactAddressLine1: 'Hyderabad',
      careersEmail: 'careers@harglim.test',
      socialFacebook: 'https://facebook.com/harglim',
      homeWhyChooseJson: JSON.stringify(pageSections),
      privacySectionsJson: JSON.stringify(pageSections),
      adminProfileImage: 'https://example.com/admin.jpg'
    })
    .expect(200);
  expect(saved.body.data.homeHeroCtaText).toBe('Browse books');
  expect(saved.body.data.adminProfileImage).toBe('https://example.com/admin.jpg');

  const publicContent = await request(app).get('/api/content').expect(200);
  expect(publicContent.headers['cache-control']).toBe('no-cache');
  expect(publicContent.body.data.homeWhyChooseJson).toBe(JSON.stringify(pageSections));
  expect(publicContent.body.data.adminProfileImage).toBeUndefined();

  const adminContent = await request(app)
    .get('/api/admin/content')
    .set('Authorization', `Bearer ${adminToken}`)
    .expect(200);
  expect(adminContent.body.data.adminProfileImage).toBe('https://example.com/admin.jpg');

  const invalid = await request(app)
    .put('/api/admin/content')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ privacySectionsJson: '{"not":"a-list"}' })
    .expect(400);
  expect(invalid.body.message).toContain('privacySectionsJson');
});

test('manual royalty statements are informational, server-calculated and voidable', async () => {
  const previousAccessFlag = process.env.AUTHOR_DASHBOARD_PAID_ACCESS_ENABLED;
  process.env.AUTHOR_DASHBOARD_PAID_ACCESS_ENABLED = 'false';
  await Order.updateOne({ _id: order._id }, { $set: {
    status: 'DELIVERED', isPaid: true, 'items.0.author': author._id, 'items.0.royaltyPerCopySnapshot': 12.5
  } });
  const authorRead = (resource) => request(app).get(`/api/authors/me/${resource}`)
    .set('Authorization', `Bearer ${authorToken}`).expect(200);
  const readAutomaticRoyalties = async () => {
    const [history, dashboard, analytics, settlements] = await Promise.all([
      authorRead('royalties'), authorRead('dashboard'), authorRead('analytics'), authorRead('royalty-settlements')
    ]);
    return {
      history: history.body.data,
      royalties: dashboard.body.data.royalties,
      analytics: analytics.body.data.summary,
      settlements: settlements.body
    };
  };
  const automaticBefore = await readAutomaticRoyalties();
  expect(automaticBefore.history.accruedKnown).toBe(12.5);
  const payload = {
    authorId: author._id,
    note: 'Publisher statement',
    items: [{ bookId: book._id, royaltyPerBook: 25.5, unitsSold: 4, totalRoyalty: 1 }],
    totalRoyalty: 1
  };
  const create = (body) => request(app)
    .post('/api/admin/manual-royalties')
    .set('Authorization', `Bearer ${adminToken}`)
    .set('Idempotency-Key', 'statement-retry-test')
    .send(body);
  const [created, retry] = await Promise.all([create(payload).expect(201), create(payload).expect(201)]);
  expect(retry.body.data._id).toBe(created.body.data._id);
  expect(created.body.data.requestKey).toBeUndefined();
  expect((await create({ ...payload, note: 'Different statement' }).expect(409)).body.error).toBe('MANUAL_ROYALTY_IDEMPOTENCY_CONFLICT');

  expect(created.body.data.items[0].bookTitle).toBe(book.title);
  expect(created.body.data.items[0].totalRoyalty).toBe(102);
  expect(created.body.data.totalUnits).toBe(4);
  expect(created.body.data.totalRoyalty).toBe(102);

  const saved = await request(app).get(`/api/admin/manual-royalties/${created.body.data._id}`)
    .set('Authorization', `Bearer ${adminToken}`).expect(200);
  expect(saved.body.data).toMatchObject({ _id: created.body.data._id, author: { _id: String(author._id) }, totalRoyalty: 102 });
  const mine = await request(app)
    .get('/api/authors/me/manual-royalties')
    .set('Authorization', `Bearer ${authorToken}`)
    .expect(200);
  expect(mine.body.data).toHaveLength(1);
  expect(mine.body.data[0]).toMatchObject({ _id: saved.body.data._id, totalRoyalty: 102 });
  expect(mine.headers['cache-control']).toBe('no-store');
  expect(mine.body.data[0].author.email).toBeUndefined();
  expect(mine.body.data[0].createdBy).toBeUndefined();
  const otherAuthor = await User.create({ name: 'Other Author', email: 'other-royalty-author@example.com', password: 'password123', role: 'author' });
  const otherStatements = await request(app).get('/api/authors/me/manual-royalties')
    .query({ authorId: String(author._id) }).set('Authorization', `Bearer ${tokenFor(otherAuthor)}`).expect(200);
  expect(otherStatements.body.data).toEqual([]);
  expect(await readAutomaticRoyalties()).toEqual(automaticBefore);

  const replacementFor = created.body.data._id;
  const replace = (key) => request(app).post('/api/admin/manual-royalties')
    .set('Authorization', `Bearer ${adminToken}`).set('Idempotency-Key', key)
    .send({ ...payload, replacementFor });
  expect((await replace('before-void').expect(409)).body.error).toBe('ROYALTY_REPLACEMENT_REQUIRES_VOID');

  await request(app)
    .post(`/api/admin/manual-royalties/${created.body.data._id}/void`)
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ reason: 'Correcting publisher statement' })
    .expect(200);

  const afterVoid = await request(app)
    .get('/api/authors/me/manual-royalties')
    .set('Authorization', `Bearer ${authorToken}`)
    .expect(200);
  expect(afterVoid.body.data).toHaveLength(0);
  const replacement = await replace('replacement-retry').expect(201);
  expect(replacement.body.data.replacementFor).toBe(replacementFor);
  expect((await replace('replacement-retry').expect(201)).body.data._id).toBe(replacement.body.data._id);
  expect((await replace('duplicate-replacement').expect(409)).body.error).toBe('ROYALTY_REPLACEMENT_EXISTS');
  for (const [status, id] of [['VOID', replacementFor], ['RECORDED', replacement.body.data._id]]) {
    const filtered = await request(app).get('/api/admin/manual-royalties').query({ authorId: String(author._id), status })
      .set('Authorization', `Bearer ${adminToken}`).expect(200);
    expect(filtered.body.data).toHaveLength(1);
    expect(filtered.body.data[0]).toMatchObject({ _id: id, status });
  }
  expect((await authorRead('manual-royalties')).body.data.map(statement => statement._id)).toEqual([replacement.body.data._id]);
  expect(await readAutomaticRoyalties()).toEqual(automaticBefore);
  if (previousAccessFlag === undefined) delete process.env.AUTHOR_DASHBOARD_PAID_ACCESS_ENABLED;
  else process.env.AUTHOR_DASHBOARD_PAID_ACCESS_ENABLED = previousAccessFlag;
});

test('preserves book language through admin, public, and author reads', async () => {
  await Book.init();
  const adminBook = `/api/admin/books/${book._id}`;
  await request(app).get(adminBook).set('Authorization', `Bearer ${adminToken}`).expect(200)
    .expect(response => expect(response.body.data.language).toBeUndefined());
  const languageUpdate = await request(app).put(adminBook).set('Authorization', `Bearer ${adminToken}`)
    .send({ language: '  తెలుగు  ' });
  expect({ status: languageUpdate.status, body: languageUpdate.body }).toMatchObject({
    status: 200, body: { data: { language: 'తెలుగు' } }
  });
  await request(app).put(adminBook).set('Authorization', `Bearer ${adminToken}`)
    .send({ language: 42 }).expect(400);
  await request(app).put(adminBook).set('Authorization', `Bearer ${adminToken}`)
    .send({ description: 'An unrelated edit' }).expect(200);
  for (const [path, token] of [[adminBook, adminToken], [`/api/books/${book.slug}`], [`/api/authors/me/books/${book._id}`, authorToken]]) {
    const read = request(app).get(path);
    if (token) read.set('Authorization', `Bearer ${token}`);
    const { body } = await read.expect(200);
    expect((body.data.book || body.data).language).toBe('తెలుగు');
  }
  const myBooks = await request(app).get('/api/authors/me/books').set('Authorization', `Bearer ${authorToken}`).expect(200);
  const search = await request(app).get('/api/search?q=Sprint').expect(200);
  for (const response of [myBooks, search]) {
    const saved = response.body.data.find(entry => entry._id === String(book._id));
    expect(saved.language).toBe('తెలుగు');
    expect(saved.catalogLanguage).toBeUndefined();
  }
});

test('frontend compatibility aliases remain restricted to admins', async () => {
  await request(app).get('/api/users').set('Authorization', `Bearer ${readerToken}`).expect(403);
  await request(app).get('/api/reviews').set('Authorization', `Bearer ${readerToken}`).expect(403);

  const users = await request(app).get('/api/users').set('Authorization', `Bearer ${adminToken}`).expect(200);
  expect(users.body.success).toBe(true);

  const reviews = await request(app).get('/api/reviews').set('Authorization', `Bearer ${adminToken}`).expect(200);
  expect(reviews.body.success).toBe(true);

  const patched = await request(app)
    .patch(`/api/admin/users/${reader._id}`)
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ status: 'Suspended' })
    .expect(200);
  expect(patched.body.data.isActive).toBe(false);
});

test('supports combined admin user update and frontend value normalization', async () => {
  const suspended = await request(app)
    .put(`/api/admin/users/${reader._id}`)
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ role: 'user', status: 'Suspended' })
    .expect(200);

  expect(suspended.body.data.role).toBe('reader');
  expect(suspended.body.data.isActive).toBe(false);

  const active = await request(app)
    .put(`/api/admin/users/${reader._id}`)
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ isActive: true })
    .expect(200);

  expect(active.body.data.isActive).toBe(true);
});

test('normalizes frontend order statuses without changing stored enum definitions', async () => {
  await request(app).put(`/api/admin/orders/${order._id}/status`)
    .set('Authorization', `Bearer ${adminToken}`).send({ status: 'Processing' }).expect(409);
  await Order.updateOne({ _id: order._id }, { isPaid: true });
  await request(app)
    .put(`/api/admin/orders/${order._id}/status`)
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ status: 'Processing' })
    .expect(200);

  expect((await Order.findById(order._id)).status).toBe('PROCESSING');
});

test('restricts tracking by order number to the owner and admin', async () => {
  const path = `/api/orders/track/${order.orderNumber}`;
  await request(app).get(path).expect(401);
  await request(app).get(path).set('Authorization', `Bearer ${authorToken}`).expect(404);
  const owner = await request(app).get(path).set('Authorization', `Bearer ${readerToken}`).expect(200);
  expect(owner.body.data.orderNumber).toBe(order.orderNumber);
  await request(app).get(path).set('Authorization', `Bearer ${adminToken}`).expect(200);
});

test('paginates private library and wishlist without duplicating stored references', async () => {
  const second = await Book.create({ title: 'Another Book', slug: 'another-book', description: 'Test',
    author: author._id, category: book.category, price: 50, status: 'published' });
  await User.updateOne({ _id: reader._id }, { $set: { library: [book._id, book._id, second._id], wishlist: [second._id] } });
  const wishlist = '/api/users/me/wishlist';
  await Promise.all([1, 2].map(() => request(app).post(wishlist).set('Authorization', `Bearer ${readerToken}`)
    .send({ bookId: book._id }).expect(200)));
  expect((await User.findById(reader._id)).wishlist).toHaveLength(2);
  for (const endpoint of [wishlist, '/api/users/me/library']) {
    const response = await request(app).get(endpoint).query({ page: 2, limit: 1, sort: 'title' })
      .set('Authorization', `Bearer ${readerToken}`).expect(200);
    expect(response.body.data.map(item => item._id)).toEqual([book.id]);
    expect(response.body.pagination).toEqual({ total: 2, page: 2, limit: 1, pages: 2 });
    const filtered = await request(app).get(endpoint).query({ q: 'Another' }).set('Authorization', `Bearer ${readerToken}`).expect(200);
    expect(filtered.body.data.map(item => item._id)).toEqual([second.id]);
  }
  await request(app).get(`/api/users/${reader._id}/library`).set('Authorization', `Bearer ${authorToken}`).expect(403);
});

test('supports admin order listing with pagination and filters', async () => {
  await Order.create({
    orderNumber: 'HM-S12-2',
    user: author._id,
    items: [{ book: book._id, quantity: 2, price: 100 }],
    shippingAddress: { fullName: 'Author Buyer', addressLine1: 'A', city: 'Hyderabad', postalCode: '2', country: 'IN', phone: '9000000001' },
    subtotal: 200,
    tax: 0,
    shippingPrice: 0,
    totalPrice: 200,
    status: 'SHIPPED'
  });

  const listed = await request(app)
    .get('/api/admin/orders?page=1&limit=1&status=SHIPPED&search=Author')
    .set('Authorization', `Bearer ${adminToken}`)
    .expect(200);

  expect(listed.body.success).toBe(true);
  expect(listed.body.pagination.total).toBe(1);
  expect(listed.body.pagination.limit).toBe(1);
  expect(listed.body.data).toHaveLength(1);
  expect(listed.body.data[0].orderNumber).toBe('HM-S12-2');
  expect(listed.body.data[0].user.email).toBe(author.email);
  expect(listed.body.data[0].items[0].book).toMatchObject({
    _id: String(book._id),
    title: 'Sprint 12 Book',
    slug: 'sprint-12-book',
    mrp: 100,
    price: 100,
    status: 'published',
    format: 'paperback'
  });
  expect(listed.body.data[0].shippingAddress.phone).toBe('9000000001');
});

test('supports admin publish request listing with pagination and filters', async () => {
  const publishPackage = await PublishPackage.create({
    name: 'Editorial',
    description: 'Editorial package',
    price: 5000
  });

  await PublishRequest.create({
    user: author._id,
    book: book._id,
    title: 'Indexed Manuscript',
    genre: 'Fiction',
    wordCount: 42000,
    packageId: publishPackage._id,
    fileUrl: 'https://example.com/manuscript.pdf',
    status: 'PENDING'
  });

  await PublishRequest.create({
    user: reader._id,
    book: book._id,
    title: 'Older Manuscript',
    genre: 'Memoir',
    wordCount: 30000,
    packageId: publishPackage._id,
    fileUrl: 'https://example.com/older.pdf',
    status: 'REJECTED'
  });

  const listed = await request(app)
    .get('/api/admin/publish-requests?page=1&limit=5&status=PENDING&search=Indexed')
    .set('Authorization', `Bearer ${adminToken}`)
    .expect(200);

  expect(listed.body.success).toBe(true);
  expect(listed.body.pagination.total).toBe(1);
  expect(listed.body.data).toHaveLength(1);
  expect(listed.body.data[0].title).toBe('Indexed Manuscript');
  expect(listed.body.data[0].user.email).toBe(author.email);
  expect(listed.body.data[0].packageId.name).toBe('Editorial');
});

test('supports book royalty percentage through admin book APIs', async () => {
  const created = await request(app)
    .post('/api/admin/books')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({
      title: 'Royalty Book',
      description: 'Royalty enabled book',
      category: book.category,
      mrp: 250,
      price: 250,
      royaltyPercentage: 15,
      status: 'published'
    })
    .expect(201);

  expect(created.body.data.royaltyPercentage).toBe(15);
  expect(created.body.data.mrp).toBe(250);
  expect(created.body.data.price).toBe(250);

  const updated = await request(app)
    .put(`/api/admin/books/${created.body.data._id}`)
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ mrp: 275, royaltyPercentage: 18 })
    .expect(200);

  expect(updated.body.data.royaltyPercentage).toBe(18);
  expect(updated.body.data.mrp).toBe(275);
  expect(updated.body.data.price).toBe(275);
});

test('supports admin book listing with pagination, search, filters, and authorization', async () => {
  await Book.create({
    title: 'Admin Listed Draft',
    slug: 'admin-listed-draft',
    description: 'Draft book visible only in admin inventory',
    author: author._id,
    category: book.category,
    mrp: 180,
    price: 180,
    status: 'draft',
    isFeatured: true
  });

  await Book.create({
    title: 'Admin Listed Published',
    slug: 'admin-listed-published',
    description: 'Published book visible in admin inventory',
    author: author._id,
    category: book.category,
    mrp: 220,
    price: 220,
    status: 'published'
  });

  await request(app)
    .get('/api/admin/books')
    .set('Authorization', `Bearer ${readerToken}`)
    .expect(403);

  const allBooks = await request(app)
    .get('/api/admin/books?page=1&limit=10&sort=title')
    .set('Authorization', `Bearer ${adminToken}`)
    .expect(200);

  expect(allBooks.body.success).toBe(true);
  expect(allBooks.body.pagination.total).toBe(3);
  expect(allBooks.body.data.map((item) => item.title)).toEqual([
    'Admin Listed Draft',
    'Admin Listed Published',
    'Sprint 12 Book'
  ]);
  expect(allBooks.body.data[0].author.email).toBe(author.email);
  expect(allBooks.body.data[0].category.slug).toBe('sprint-12');

  const filtered = await request(app)
    .get('/api/admin/books?status=draft&search=Listed&isFeatured=true&page=1&limit=5')
    .set('Authorization', `Bearer ${adminToken}`)
    .expect(200);

  expect(filtered.body.pagination.total).toBe(1);
  expect(filtered.body.data[0].title).toBe('Admin Listed Draft');
  expect(filtered.body.data[0].status).toBe('draft');
});

test('supports admin book detail by id including non-public book states', async () => {
  const draft = await Book.create({
    title: 'Admin Detail Draft',
    slug: 'admin-detail-draft',
    description: 'Draft detail for admin edit screen',
    author: author._id,
    category: book.category,
    mrp: 190,
    price: 190,
    status: 'draft'
  });

  await request(app)
    .get(`/api/admin/books/${draft._id}`)
    .set('Authorization', `Bearer ${readerToken}`)
    .expect(403);

  const detail = await request(app)
    .get(`/api/admin/books/${draft._id}`)
    .set('Authorization', `Bearer ${adminToken}`)
    .expect(200);

  expect(detail.body.success).toBe(true);
  expect(detail.body.data._id).toBe(draft._id.toString());
  expect(detail.body.data.status).toBe('draft');
  expect(detail.body.data.author.email).toBe(author.email);
  expect(detail.body.data.category.slug).toBe('sprint-12');
});

test('supports legacy book price compatibility and rejects mrp conflicts', async () => {
  const legacy = await request(app)
    .post('/api/admin/books')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({
      title: 'Legacy Price Book',
      description: 'Legacy price compatibility book',
      category: book.category,
      price: 300,
      status: 'published'
    })
    .expect(201);

  expect(legacy.body.data.mrp).toBe(300);
  expect(legacy.body.data.price).toBe(300);

  await request(app)
    .post('/api/admin/books')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({
      title: 'Conflicting Price Book',
      description: 'Conflicting price compatibility book',
      category: book.category,
      mrp: 300,
      price: 350,
      status: 'published'
    })
    .expect(400);
});

test('applies public catalog search, filters, and sorting before pagination', async () => {
  await Book.syncIndexes();
  const otherCategory = await Category.create({ name: 'Other Catalog', slug: 'other-catalog' });

  await Book.create([
    {
      title: 'Publishing Essentials', slug: 'publishing-essentials', description: 'Publishing workflow',
      author: author._id, category: book.category, mrp: 250, format: 'paperback', ratings: 4.2,
      isFeatured: true, status: 'published'
    },
    {
      title: 'Publishing Advanced', slug: 'publishing-advanced', description: 'Publishing operations',
      author: author._id, category: book.category, mrp: 450, format: 'paperback', ratings: 4.8,
      isFeatured: false, status: 'published'
    },
    {
      title: 'Publishing Elsewhere', slug: 'publishing-elsewhere', description: 'Publishing in another category',
      author: author._id, category: otherCategory._id, mrp: 350, format: 'paperback', ratings: 5,
      status: 'published'
    }
  ]);

  const page = await request(app)
    .get('/api/books?q=Publishing&category=sprint-12&format=paperback&minRating=4&sort=price_desc&page=1&limit=1')
    .expect(200);

  expect(page.body.pagination).toEqual({ total: 2, page: 1, limit: 1, pages: 2 });
  expect(page.body.data).toHaveLength(1);
  expect(page.body.data[0].title).toBe('Publishing Advanced');

  const search = await request(app)
    .get('/api/search?q=Publishing&category=sprint-12&featured=true&page=1&limit=10')
    .expect(200);

  expect(search.body.pagination.total).toBe(1);
  expect(search.body.data[0].title).toBe('Publishing Essentials');

  await request(app).get('/api/books?featured=not-a-boolean').expect(400);
  await request(app).get('/api/books?minPrice=500&maxPrice=100').expect(400);
});

test('preserves saved address state and supports explicit profile clearing', async () => {
  const saved = await request(app)
    .put('/api/users/me/addresses')
    .set('Authorization', `Bearer ${readerToken}`)
    .send({ addresses: [{
      label: 'Home', fullName: 'Reader', addressLine1: '12 MG Road', city: 'Bengaluru',
      state: 'Karnataka', postalCode: '560001', country: 'India', isDefault: true
    }] })
    .expect(200);

  expect(saved.body.data[0].state).toBe('Karnataka');
  const readback = await request(app)
    .get('/api/users/me/addresses')
    .set('Authorization', `Bearer ${readerToken}`)
    .expect(200);
  expect(readback.body.data[0].state).toBe('Karnataka');

  await request(app)
    .put('/api/users/me')
    .set('Authorization', `Bearer ${readerToken}`)
    .send({ profilePicture: 'https://example.com/reader.jpg' })
    .expect(200);
  const clearedReader = await request(app)
    .put('/api/users/me')
    .set('Authorization', `Bearer ${readerToken}`)
    .send({ profilePicture: null })
    .expect(200);
  expect(clearedReader.body.data.profilePicture).toBe('');

  await request(app)
    .put(`/api/authors/${author._id}`)
    .set('Authorization', `Bearer ${authorToken}`)
    .send({ bio: 'Temporary bio', profilePicture: authorProfileImage })
    .expect(200);
  const clearedAuthor = await request(app)
    .put(`/api/authors/${author._id}`)
    .set('Authorization', `Bearer ${authorToken}`)
    .send({ bio: '', profilePicture: null })
    .expect(200);
  expect(clearedAuthor.body.data.bio).toBe('');
  expect(clearedAuthor.body.data.profilePicture).toBe('');
});

test('preserves omitted payout fields and never returns the raw account number', async () => {
  await request(app)
    .put(`/api/authors/${author._id}/payment-details`)
    .set('Authorization', `Bearer ${authorToken}`)
    .send({ paymentDetails: {
      accountHolderName: 'Author Name', bankName: 'First Bank', accountNumber: '123456789', ifscCode: 'TEST0001'
    } })
    .expect(200);

  const partial = await request(app)
    .put(`/api/authors/${author._id}/payment-details`)
    .set('Authorization', `Bearer ${authorToken}`)
    .send({ paymentDetails: { bankName: 'Updated Bank' } })
    .expect(200);

  expect(partial.body.data.bankName).toBe('Updated Bank');
  expect(partial.body.data.accountNumberMasked).toBe('*****6789');
  expect(partial.body.data.accountNumber).toBeUndefined();

  const readback = await request(app)
    .get('/api/authors/me/payment-details')
    .set('Authorization', `Bearer ${authorToken}`)
    .expect(200);
  expect(readback.body.data.accountNumberMasked).toBe('*****6789');
  expect(JSON.stringify(readback.body)).not.toContain('123456789');
});

test('validates nested CMS sections and gives canonical fields precedence over legacy mirrors', async () => {
  const canonical = await request(app)
    .put('/api/admin/content')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({
      faq: [],
      faqsJson: '[{"question":"stale","answer":"stale"}]',
      announcements: [{ title: 'Canonical', message: 'Keep this', active: false }],
      announcementText: 'stale legacy announcement',
      siteSettings: { siteContent: { homeWhyChooseJson: '[{"title":"Editorial support"}]' } }
    })
    .expect(200);

  expect(canonical.body.data.faq).toEqual([]);
  expect(canonical.body.data.announcements).toHaveLength(1);
  expect(canonical.body.data.announcements[0].title).toBe('Canonical');
  expect(canonical.body.data.siteSettings.siteContent.homeWhyChooseJson)
    .toBe('[{"title":"Editorial support"}]');

  await request(app)
    .put('/api/admin/content')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ siteSettings: { siteContent: { homeWhyChooseJson: '{"not":"an array"}' } } })
    .expect(400);
});
