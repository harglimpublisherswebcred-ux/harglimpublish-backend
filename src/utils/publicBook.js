const fields = (
  '_id title slug description author category price mrp discountPrice coverImage stock '
  + 'ratings reviewCount status isBestseller isFeatured isNewRelease isbn pages format '
  + 'language catalogLanguage createdAt updatedAt'
).split(' ');

const PUBLIC_BOOK_FIELDS = fields.join(' ');

// Apply the same allowlist at the response boundary, including for lean and legacy records.
const serializePublicBook = (book) => {
  const source = typeof book.toObject === 'function' ? book.toObject() : book;
  const result = {};
  for (const field of fields) {
    if (field !== 'catalogLanguage' && source[field] !== undefined) result[field] = source[field];
  }
  for (const [field, allowed] of Object.entries({
    author: ['_id', 'name', 'bio', 'profilePicture'], category: ['_id', 'name', 'slug']
  })) {
    const value = result[field];
    if (value && typeof value === 'object' && !value.toHexString) {
      result[field] = Object.fromEntries(allowed.filter(key => value[key] !== undefined).map(key => [key, value[key]]));
    }
  }
  if (result.language == null && source.catalogLanguage !== undefined) result.language = source.catalogLanguage;
  return result;
};

module.exports = { PUBLIC_BOOK_FIELDS, serializePublicBook };
