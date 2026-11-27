const MAX_BOOK_LANGUAGE_LENGTH = 80;

const normalizeBookLanguage = (value) => {
  if (value === undefined) return undefined;
  if (typeof value === 'string') {
    const language = value.normalize('NFC').trim().replace(/\s+/gu, ' ');
    if (language && language.length <= MAX_BOOK_LANGUAGE_LENGTH && /\p{L}/u.test(language)
      && !/[\p{Cc}\p{Cf}]/u.test(language)) return language;
  }
  const error = new Error(`language must be a non-empty language name of at most ${MAX_BOOK_LANGUAGE_LENGTH} characters`);
  error.statusCode = 400;
  error.code = typeof value === 'string' ? 'BOOK_LANGUAGE_INVALID' : 'BOOK_LANGUAGE_INVALID_TYPE';
  throw error;
};

module.exports = { normalizeBookLanguage, MAX_BOOK_LANGUAGE_LENGTH };
