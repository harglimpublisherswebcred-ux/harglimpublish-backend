const jwt = require('jsonwebtoken');
const { getJwtSecret } = require('../config/environment');

const generateToken = (id, authVersion = 0) => {
  return jwt.sign({ id, authVersion }, getJwtSecret(), {
    expiresIn: process.env.JWT_EXPIRE || '30d',
  });
};

module.exports = { generateToken };
