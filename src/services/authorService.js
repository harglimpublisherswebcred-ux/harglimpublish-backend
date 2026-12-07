const authorRepository = require('../repositories/authorRepository');
const mongoose = require('mongoose');
const { serializePublicBook } = require('../utils/publicBook');

const pageMeta = (page, limit, defaultLimit = 12) => {
  const pageNum = Math.max(parseInt(page, 10) || 1, 1);
  const limitNum = Math.min(Math.max(parseInt(limit, 10) || defaultLimit, 1), 100);
  return { pageNum, limitNum, skip: (pageNum - 1) * limitNum };
};

const authorizeAuthor = (authorId, actor) => {
  if (String(actor.id || actor._id) !== String(authorId) && actor.role !== 'admin') {
    const error = new Error('Not authorized');
    error.statusCode = 403;
    throw error;
  }
};

const authorDashboardService = require('./authorDashboardService');

class AuthorService {
  constructor(repository = authorRepository) {
    this.repository = repository;
  }

  async listAuthors({ page, limit, search, q } = {}) {
    const { pageNum, limitNum, skip } = pageMeta(page, limit);
    const filter = { role: 'author', isActive: { $ne: false } };
    const term = q ?? search ?? '';
    if (typeof term !== 'string' || term.length > 100) {
      const error = new Error('Invalid author search');
      error.statusCode = 400;
      throw error;
    }
    if (term.trim()) filter.name = new RegExp(term.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    const [authors, total] = await Promise.all([this.repository.findAuthors(filter, { skip, limit: limitNum }), this.repository.countAuthors(filter)]);
    const counts = await this.repository.countPublishedBooksByAuthors(authors.map(author => author._id));
    const byAuthor = new Map(counts.map(item => [String(item._id), item.total]));
    const data = authors.map((author) => ({
      ...author.toObject(),
      bookCount: byAuthor.get(String(author._id)) || 0
    }));
    return { data, pagination: { total, page: pageNum, limit: limitNum, pages: Math.ceil(total / limitNum) } };
  }

  async getAuthorById(id) {
    if (!mongoose.isValidObjectId(id)) {
      const error = new Error('Author not found');
      error.statusCode = 404;
      throw error;
    }
    const author = await this.repository.findAuthorById(id);
    if (!author) {
      const error = new Error('Author not found');
      error.statusCode = 404;
      throw error;
    }
    return author;
  }

  async getAuthorBooks(authorId, { page, limit, sort } = {}) {
    await this.getAuthorById(authorId);
    const { pageNum, limitNum, skip } = pageMeta(page, limit);
    let sortQuery = '-createdAt';
    if (sort === '-sales') sortQuery = '-sales';
    const [books, total] = await Promise.all([
      this.repository.findPublishedBooksByAuthor(authorId, { sort: sortQuery, skip, limit: limitNum }),
      this.repository.countPublishedBooksByAuthor(authorId)
    ]);
    return { data: books.map(serializePublicBook), pagination: { total, page: pageNum, pages: Math.ceil(total / limitNum) } };
  }

  async getAuthorStats(authorId, actor) {
    authorizeAuthor(authorId, actor);
    const summary = await authorDashboardService.getDashboardSummary(authorId, actor);
    return {
      totalBooks: summary.books.total,
      publishedBooks: summary.books.published,
      totalSales: summary.sales.unitsSold,
      totalRevenue: summary.sales.grossBookRevenue,
      accruedRoyalty: summary.royalties.accrued,
      summary
    };
  }

  async getRoyaltiesHistory(authorId, actor, query = {}) {
    authorizeAuthor(authorId, actor);
    return authorDashboardService.getAuthorRoyaltyHistory(authorId, actor, query);
  }
}

module.exports = new AuthorService();
module.exports.AuthorService = AuthorService;
