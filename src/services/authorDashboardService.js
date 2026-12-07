const authorDashboardRepository = require('../repositories/authorDashboardRepository');
const User = require('../models/User');
const { royaltyForOrderItem, royaltyPerCopyFromBook } = require('../utils/royaltyCalculation');

const serviceError = (message, statusCode) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

const roundMoney = (num) => Math.round((num + Number.EPSILON) * 100) / 100;
const DAY_MS = 86400000;

const readPeriodDate = (value, field, endOfDay = false) => {
  if (value === undefined) return null;
  const day = typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);
  const date = new Date(day && endOfDay ? `${value}T23:59:59.999Z` : value);
  if (typeof value !== 'string' || !Number.isFinite(+date) || (day && date.toISOString().slice(0, 10) !== value)) {
    throw serviceError(`${field} must be a valid date`, 400);
  }
  return date;
};

const authorizeAuthorOrAdmin = (authorId, actor) => {
  const actorId = String(actor._id || actor.id);
  if (actorId !== String(authorId) && actor.role !== 'admin') {
    throw serviceError('Not authorized to access this author dashboard', 403);
  }
};

class AuthorDashboardService {
  constructor(repository = authorDashboardRepository) {
    this.repository = repository;
  }

  async getDashboardSummary(authorId, actor) {
    authorizeAuthorOrAdmin(authorId, actor);

    const [bookCounts, { orders, authorBookMap }] = await Promise.all([
      this.repository.getBookCountsByAuthor(authorId),
      this.repository.findVerifiedOrdersForAuthor(authorId)
    ]);

    let totalUnitsSold = 0;
    let totalGrossRevenue = 0;
    let totalAccruedKnown = 0;
    let unresolvedLegacySales = 0;
    const unattributed = { unitsSold: 0, grossBookRevenue: 0, knownAccruedRoyalty: 0, unresolvedLegacySales: 0 };

    const bookStatsMap = new Map();
    authorBookMap.forEach((book, id) => {
      bookStatsMap.set(id, {
        bookId: book._id,
        title: book.title,
        coverImage: book.coverImage || '',
        status: book.status,
        unitsSold: 0,
        grossBookRevenue: 0,
        knownAccruedRoyalty: 0,
        unresolvedLegacySales: 0,
        currentRoyaltyPercentage: typeof book.royaltyPercentage === 'number' ? book.royaltyPercentage : 0,
        royaltyPerCopy: royaltyPerCopyFromBook(book)
      });
    });

    const recentSales = [];

    orders.forEach((order) => {
      order.items.forEach((item) => {
        const itemBookId = item.book ? (item.book._id || item.book).toString() : null;
        const itemAuthorId = item.author ? item.author.toString() : (item.book && item.book.author ? item.book.author.toString() : null);

        const isAuthorBook = itemAuthorId ? itemAuthorId === String(authorId) : authorBookMap.has(itemBookId);

        if (isAuthorBook) {
          const qty = item.quantity || 0;
          const unitPrice = item.price || 0;
          const lineGross = qty * unitPrice;

          totalUnitsSold += qty;
          totalGrossRevenue += lineGross;

          const royalty = royaltyForOrderItem(item);
          const pct = royalty.royaltyPercentage;
          const lineRoyalty = royalty.royaltyAmount;
          const royaltyStatus = lineRoyalty === null ? 'HISTORICAL_RATE_UNAVAILABLE' : 'CALCULATED';

          if (lineRoyalty !== null) {
            totalAccruedKnown += lineRoyalty;
          } else {
            unresolvedLegacySales += 1;
          }

          const bStat = bookStatsMap.get(itemBookId) || unattributed;
          bStat.unitsSold += qty;
          bStat.grossBookRevenue += lineGross;
          if (lineRoyalty !== null) {
            bStat.knownAccruedRoyalty += lineRoyalty;
          } else {
            bStat.unresolvedLegacySales += 1;
          }

          if (recentSales.length < 10) {
            recentSales.push({
              orderNumber: order.orderNumber,
              bookId: itemBookId,
              bookTitle: item.book?.title ?? null,
              bookIdentityStatus: item.book?.title ? 'KNOWN' : 'UNAVAILABLE',
              quantity: qty,
              unitPrice,
              grossRevenue: roundMoney(lineGross),
              royaltyPercentageSnapshot: pct,
              royaltyPerCopy: royalty.royaltyPerCopy,
              royaltyPerCopySnapshot: royalty.source === 'CHARGE_SNAPSHOT' ? royalty.royaltyPerCopy : null,
              accruedRoyalty: lineRoyalty,
              royaltyStatus,
              saleDate: order.createdAt,
              status: order.status
            });
          }
        }
      });
    });

    const topBooks = Array.from(bookStatsMap.values())
      .map((b) => ({
        ...b,
        grossBookRevenue: roundMoney(b.grossBookRevenue),
        knownAccruedRoyalty: roundMoney(b.knownAccruedRoyalty)
      }))
      .sort((a, b) => b.unitsSold - a.unitsSold);

    const dataStatus = unresolvedLegacySales > 0 ? 'PARTIAL' : 'COMPLETE';

    const royaltySettlementRepository = require('../repositories/royaltySettlementRepository');
    const [{ eligibleItems }, settlementMetrics] = await Promise.all([
      royaltySettlementRepository.findEligibleOrderItemsForAuthor(authorId),
      royaltySettlementRepository.getAuthorSettlementMetrics(authorId)
    ]);

    const eligibleUnsettled = eligibleItems.reduce((sum, item) => sum + item.royaltyAmount, 0);

    return {
      books: bookCounts,
      sales: {
        unitsSold: totalUnitsSold,
        grossBookRevenue: roundMoney(totalGrossRevenue),
        unattributed: {
          ...unattributed,
          grossBookRevenue: roundMoney(unattributed.grossBookRevenue),
          knownAccruedRoyalty: roundMoney(unattributed.knownAccruedRoyalty)
        }
      },
      royalties: {
        accruedKnown: roundMoney(totalAccruedKnown),
        accrued: roundMoney(totalAccruedKnown),
        eligibleUnsettled: roundMoney(eligibleUnsettled),
        settledPendingPayment: settlementMetrics.settledPendingPayment,
        paidLifetime: settlementMetrics.paidLifetime,
        currency: 'INR',
        dataStatus,
        unresolvedLegacySales
      },
      topBooks,
      recentSales
    };
  }

  async getAuthorAnalytics(authorId, actor, { range = '30d', from, to } = {}) {
    authorizeAuthorOrAdmin(authorId, actor);

    const custom = from !== undefined || to !== undefined;
    if (custom && (from === undefined || to === undefined)) throw serviceError('from and to are required together', 400);
    const days = /^\d+d?$/.test(range) ? parseInt(range, 10) : NaN;
    if (!custom && !(days >= 1 && days <= 365)) throw serviceError('range must be between 1 and 365 days', 400);
    const endDate = custom ? readPeriodDate(to, 'to', true) : new Date();
    const startDate = custom ? readPeriodDate(from, 'from') : new Date(+endDate - days * DAY_MS);
    if (startDate > endDate || endDate - startDate > 365 * DAY_MS) throw serviceError('Invalid date range or range exceeds 365 days', 400);

    const { orders, authorBookMap } = await this.repository.findVerifiedOrdersForAuthor(authorId);

    const timeMap = new Map();

    orders.forEach((order) => {
      const orderDate = order.createdAt;
      if (orderDate >= startDate && orderDate <= endDate) {
        const dateStr = orderDate.toISOString().split('T')[0];

        if (!timeMap.has(dateStr)) {
          timeMap.set(dateStr, { date: dateStr, orders: 0, saleLines: 0, units: 0, revenue: 0, knownRoyalty: 0, unresolvedLegacyCount: 0 });
        }

        const bucket = timeMap.get(dateStr);
        const previousLines = bucket.saleLines;

        order.items.forEach((item) => {
          const itemBookId = item.book ? (item.book._id || item.book).toString() : null;
          const itemAuthorId = item.author ? item.author.toString() : (item.book && item.book.author ? item.book.author.toString() : null);

          if (itemAuthorId ? itemAuthorId === String(authorId) : authorBookMap.has(itemBookId)) {
            const qty = item.quantity || 0;
            const unitPrice = item.price || 0;
            const gross = qty * unitPrice;

            bucket.units += qty;
            bucket.saleLines += 1;
            bucket.revenue += gross;

            const royalty = royaltyForOrderItem(item);
            if (royalty.royaltyAmount !== null) {
              bucket.knownRoyalty += royalty.royaltyAmount;
            } else {
              bucket.unresolvedLegacyCount += 1;
            }
          }
        });
        if (bucket.saleLines > previousLines) bucket.orders += 1;
      }
    });

    const totals = { orders: 0, saleLines: 0, units: 0, revenue: 0, knownRoyalty: 0, unresolvedLegacyCount: 0 };
    const roundTotals = (values) => ({ ...values, revenue: roundMoney(values.revenue), knownRoyalty: roundMoney(values.knownRoyalty) });
    const series = Array.from(timeMap.values())
      .filter((item) => item.orders > 0)
      .map((item) => {
        for (const field of Object.keys(totals)) totals[field] += item[field];
        return roundTotals(item);
      })
      .sort((a, b) => a.date.localeCompare(b.date));

    return {
      period: custom ? 'custom' : range,
      startDate,
      endDate,
      bounds: { from: startDate, to: endDate, timezone: 'UTC', inclusion: 'inclusive' },
      summary: { ...roundTotals(totals), orderCount: totals.orders, saleLineCount: totals.saleLines, currency: 'INR', dataStatus: totals.unresolvedLegacyCount ? 'PARTIAL' : 'COMPLETE' },
      series
    };
  }

  async getAuthorBookPerformance(authorId, actor) {
    authorizeAuthorOrAdmin(authorId, actor);
    const summary = await this.getDashboardSummary(authorId, actor);
    return summary.topBooks;
  }

  async getAuthorRoyaltyHistory(authorId, actor, { page = 1, limit = 10, bookId, from, to } = {}) {
    authorizeAuthorOrAdmin(authorId, actor);

    const { orders, authorBookMap } = await this.repository.findVerifiedOrdersForAuthor(authorId);
    const user = await User.findById(authorId);

    const allTransactions = [];

    const fromDate = readPeriodDate(from, 'from');
    const toDate = readPeriodDate(to, 'to', true);
    if (fromDate && toDate && fromDate > toDate) throw serviceError('from must be before or equal to to', 400);

    orders.forEach((order) => {
      const orderDate = order.createdAt;
      if ((fromDate && orderDate < fromDate) || (toDate && orderDate > toDate)) {
        return;
      }

      order.items.forEach((item) => {
        const itemBookId = item.book ? (item.book._id || item.book).toString() : null;
        const itemAuthorId = item.author ? item.author.toString() : (item.book && item.book.author ? item.book.author.toString() : null);

        if (bookId && itemBookId !== String(bookId)) {
          return;
        }

        if (itemAuthorId ? itemAuthorId === String(authorId) : authorBookMap.has(itemBookId)) {
          const qty = item.quantity || 0;
          const unitPrice = item.price || 0;
          const gross = qty * unitPrice;

          const royalty = royaltyForOrderItem(item);
          const pct = royalty.royaltyPercentage;
          const lineRoyalty = royalty.royaltyAmount;
          const royaltyStatus = lineRoyalty === null ? 'HISTORICAL_RATE_UNAVAILABLE' : 'CALCULATED';

          allTransactions.push({
            orderNumber: order.orderNumber,
            bookId: itemBookId,
            bookTitle: item.book?.title ?? null,
            bookIdentityStatus: item.book?.title ? 'KNOWN' : 'UNAVAILABLE',
            quantity: qty,
            unitPrice,
            grossBookRevenue: roundMoney(gross),
            royaltyPercentageSnapshot: pct,
            royaltyPerCopy: royalty.royaltyPerCopy,
            royaltyPerCopySnapshot: royalty.source === 'CHARGE_SNAPSHOT' ? royalty.royaltyPerCopy : null,
            royaltyAmount: lineRoyalty,
            royaltyStatus,
            saleDate: order.createdAt,
            status: 'ACCRUED'
          });
        }
      });
    });

    const pageNum = Math.max(parseInt(page, 10) || 1, 1);
    const limitNum = Math.min(Math.max(parseInt(limit, 10) || 10, 1), 100);
    const skip = (pageNum - 1) * limitNum;

    const total = allTransactions.length;
    const paginatedHistory = allTransactions.slice(skip, skip + limitNum);

    const knownAccruedTotal = allTransactions.reduce((acc, curr) => acc + (curr.royaltyAmount !== null ? curr.royaltyAmount : 0), 0);
    const unresolvedCount = allTransactions.filter((curr) => curr.royaltyStatus === 'HISTORICAL_RATE_UNAVAILABLE').length;
    const dataStatus = unresolvedCount > 0 ? 'PARTIAL' : 'COMPLETE';

    return {
      balance: roundMoney(user ? user.royaltiesBalance || knownAccruedTotal : knownAccruedTotal),
      accruedKnown: roundMoney(knownAccruedTotal),
      accruedTotal: roundMoney(knownAccruedTotal),
      currency: 'INR',
      dataStatus,
      unresolvedLegacySales: unresolvedCount,
      history: paginatedHistory,
      pagination: {
        total,
        page: pageNum,
        pages: Math.ceil(total / limitNum) || 1,
        limit: limitNum
      }
    };
  }
}

module.exports = new AuthorDashboardService();
module.exports.AuthorDashboardService = AuthorDashboardService;
