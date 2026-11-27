const mongoose = require('mongoose');
const { createHash } = require('crypto');
const manualRoyaltyRepository = require('../repositories/manualRoyaltyRepository');
const logger = require('../utils/logger');

const serviceError = (message, statusCode = 400, code) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  error.code = code;
  return error;
};

const parseDate = (value, field, endOfDay = false) => {
  if (value === undefined) return undefined;
  const day = typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);
  const date = new Date(day && endOfDay ? `${value}T23:59:59.999Z` : value);
  if (typeof value !== 'string' || Number.isNaN(date.getTime())
    || (day && date.toISOString().slice(0, 10) !== value)) throw serviceError(`${field} must be a valid date`);
  return date;
};

const parseDateRange = (from, to, startField = 'from', endField = 'to') => {
  const start = parseDate(from, startField);
  const end = parseDate(to, endField, true);
  if (start && end && start > end) throw serviceError(`${startField} must be before or equal to ${endField}`);
  return { start, end };
};

const createdAtFilter = ({ from, to }) => {
  const { start, end } = parseDateRange(from, to);
  return start || end ? { createdAt: { ...(start && { $gte: start }), ...(end && { $lte: end }) } } : {};
};

const toPaise = (value) => {
  if (typeof value !== 'string' && typeof value !== 'number') return NaN;
  const match = String(value).match(/^(\d+)(?:\.(\d{1,2}))?$/);
  return match ? Number(match[1]) * 100 + Number((match[2] || '').padEnd(2, '0')) : NaN;
};

const parsePage = ({ page, limit } = {}) => {
  const pageNumber = Math.max(Number.parseInt(page, 10) || 1, 1);
  const limitNumber = Math.min(Math.max(Number.parseInt(limit, 10) || 20, 1), 100);
  return { page: pageNumber, limit: limitNumber, skip: (pageNumber - 1) * limitNumber };
};

class ManualRoyaltyService {
  constructor(repository = manualRoyaltyRepository) {
    this.repository = repository;
  }

  async createStatement(payload = {}, actor, requestKey) {
    if (!mongoose.isObjectIdOrHexString(payload.authorId)) throw serviceError('Invalid authorId');
    requestKey ??= payload.idempotencyKey;
    if (requestKey !== undefined && (typeof requestKey !== 'string' || !/^[A-Za-z0-9._:-]{1,128}$/.test(requestKey))) {
      throw serviceError('Invalid Idempotency-Key', 400, 'INVALID_IDEMPOTENCY_KEY');
    }
    const createdBy = actor._id || actor.id;
    const author = await this.repository.findAuthorById(payload.authorId);
    if (!author) throw serviceError('Author not found', 404);
    const { replacementFor } = payload;
    if (replacementFor !== undefined) {
      if (!mongoose.isObjectIdOrHexString(replacementFor)) throw serviceError('Invalid replacementFor');
      const original = await this.repository.findById(replacementFor);
      if (!original || String(original.author?._id || original.author) !== String(author._id)) {
        throw serviceError('Royalty statement to replace was not found for the selected author', 404);
      }
      if (original.status !== 'VOID') {
        throw serviceError('Void the original statement before replacing it', 409, 'ROYALTY_REPLACEMENT_REQUIRES_VOID');
      }
    }
    if (!Array.isArray(payload.items) || payload.items.length < 1 || payload.items.length > 100) {
      throw serviceError('items must contain between 1 and 100 entries');
    }

    const { start: periodStart, end: periodEnd } = parseDateRange(payload.periodStart, payload.periodEnd, 'periodStart', 'periodEnd');

    const items = [];
    let totalUnits = 0;
    let totalPaise = 0;
    for (let index = 0; index < payload.items.length; index += 1) {
      const input = payload.items[index] || {};
      const paisePerBook = toPaise(input.royaltyPerBook);
      const unitsSold = Number(input.unitsSold);
      if (!Number.isSafeInteger(paisePerBook) || paisePerBook <= 0) {
        throw serviceError(`items[${index}].royaltyPerBook must be greater than 0 with up to two decimal places`);
      }
      if (!Number.isSafeInteger(unitsSold) || unitsSold < 1 || !['string', 'number'].includes(typeof input.unitsSold)) {
        throw serviceError(`items[${index}].unitsSold must be an integer greater than or equal to 1`);
      }
      const linePaise = paisePerBook * unitsSold;
      totalUnits += unitsSold;
      totalPaise += linePaise;
      if (!Number.isSafeInteger(totalUnits) || !Number.isSafeInteger(totalPaise)) throw serviceError('Statement totals exceed the supported range');

      let book;
      let bookTitle = String(input.bookTitle || '').trim();
      if (input.bookId) {
        if (!mongoose.isObjectIdOrHexString(input.bookId)) throw serviceError(`items[${index}].bookId is invalid`);
        book = await this.repository.findBookById(input.bookId);
        if (!book) throw serviceError(`items[${index}].book was not found`, 404);
        if (String(book.author) !== String(author._id)) {
          throw serviceError(`items[${index}].book does not belong to the selected author`);
        }
        bookTitle = book.title;
      }
      if (!bookTitle) throw serviceError(`items[${index}].bookTitle is required`);

      items.push({
        ...(book && { book: book._id }),
        bookTitle,
        royaltyPerBook: paisePerBook / 100,
        unitsSold,
        totalRoyalty: linePaise / 100,
      });
    }

    const hashRequest = (end) => createHash('sha256').update(JSON.stringify({
      authorId: String(author._id),
      periodStart: periodStart?.toISOString() || null,
      periodEnd: end?.toISOString() || null,
      note: payload.note ? String(payload.note).trim() : null,
      replacementFor: replacementFor === undefined ? null : String(new mongoose.Types.ObjectId(replacementFor)),
      items: items.map(item => ({
        book: item.book ? String(item.book) : null,
        bookTitle: item.bookTitle,
        royaltyPerBook: item.royaltyPerBook,
        unitsSold: item.unitsSold,
        totalRoyalty: item.totalRoyalty
      }))
    })).digest('hex');
    const requestHash = requestKey && hashRequest(periodEnd);
    const replay = async () => {
      const previous = await this.repository.findByIdempotencyKey(createdBy, requestKey);
      if (!previous) return null;
      const legacyDate = typeof payload.periodEnd === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(payload.periodEnd);
      if (previous.requestHash !== requestHash && (!legacyDate || previous.requestHash !== hashRequest(new Date(payload.periodEnd)))) {
        throw serviceError('Idempotency-Key already used for a different statement', 409, 'MANUAL_ROYALTY_IDEMPOTENCY_CONFLICT');
      }
      return this.repository.findById(previous._id);
    };
    if (requestKey) {
      const previous = await replay();
      if (previous) return previous;
    }

    let statement;
    try {
      statement = await this.repository.create({
        author: author._id,
        createdBy,
        ...(requestKey && { idempotencyKey: requestKey, requestHash }),
        ...(replacementFor !== undefined && { replacementFor }),
        periodStart,
        periodEnd,
        note: payload.note ? String(payload.note).trim() : undefined,
        items,
        totalUnits,
        totalRoyalty: totalPaise / 100,
        currency: 'INR',
        status: 'RECORDED',
      });
    } catch (error) {
      if (requestKey && error.code === 11000) {
        const previous = await replay();
        if (previous) return previous;
      }
      if (error.code === 11000 && error.keyPattern?.replacementFor) {
        throw serviceError('A recorded replacement already exists', 409, 'ROYALTY_REPLACEMENT_EXISTS');
      }
      throw error;
    }
    logger.info('manual_royalty.created', {
      statementId: String(statement._id), authorId: String(author._id), actorId: String(actor._id || actor.id),
    });
    return this.repository.findById(statement._id);
  }

  async listAdmin(filters = {}) {
    const { page, limit, skip } = parsePage(filters);
    const query = createdAtFilter(filters);
    if (filters.authorId) {
      if (!mongoose.isObjectIdOrHexString(filters.authorId)) throw serviceError('Invalid authorId');
      query.author = filters.authorId;
    }
    if (filters.status !== undefined) {
      if (!['RECORDED', 'VOID'].includes(filters.status)) throw serviceError('status must be RECORDED or VOID');
      query.status = filters.status;
    }
    const result = await this.repository.list(query, { skip, limit });
    return { data: result.data, pagination: { total: result.total, page, limit, pages: Math.ceil(result.total / limit) } };
  }

  async listForAuthor(authorId, filters = {}) {
    const { page, limit, skip } = parsePage(filters);
    const result = await this.repository.list({ author: authorId, status: 'RECORDED', ...createdAtFilter(filters) }, { skip, limit, forAuthor: true });
    return { data: result.data, pagination: { total: result.total, page, limit, pages: Math.ceil(result.total / limit) } };
  }

  async getStatement(id) {
    if (!mongoose.isObjectIdOrHexString(id)) throw serviceError('Manual royalty statement not found', 404);
    const statement = await this.repository.findById(id);
    if (!statement) throw serviceError('Manual royalty statement not found', 404);
    return statement;
  }

  async voidStatement(id, reason, actor) {
    if (!mongoose.isObjectIdOrHexString(id)) throw serviceError('Manual royalty statement not found', 404);
    const normalizedReason = String(reason || '').trim();
    if (!normalizedReason) throw serviceError('reason is required');
    const existing = await this.repository.findById(id);
    if (!existing) throw serviceError('Manual royalty statement not found', 404);
    if (existing.status === 'VOID') throw serviceError('Manual royalty statement is already void', 409);
    const statement = await this.repository.voidRecorded(id, {
      voidReason: normalizedReason,
      voidedAt: new Date(),
      voidedBy: actor._id || actor.id,
    });
    if (!statement) throw serviceError('Manual royalty statement could not be voided', 409);
    logger.info('manual_royalty.voided', {
      statementId: String(statement._id), actorId: String(actor._id || actor.id),
    });
    return statement;
  }
}

module.exports = new ManualRoyaltyService();
module.exports.ManualRoyaltyService = ManualRoyaltyService;
