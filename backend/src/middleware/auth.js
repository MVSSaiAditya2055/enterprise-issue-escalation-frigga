const jwt = require('jsonwebtoken');
const User = require('../models/User');
const AppError = require('../utils/AppError');

// Resolve a verified bearer token to an active user before protected handlers run.
async function requireAuthentication(req, res, next) {
  const authorization = req.get('authorization');
  if (!authorization || !authorization.startsWith('Bearer ')) {
    return next(new AppError(401, 'Authentication is required.'));
  }

  let payload;
  try {
    payload = jwt.verify(authorization.slice(7), process.env.JWT_SECRET);
  } catch (error) {
    return next(new AppError(401, 'The authentication token is invalid or expired.'));
  }

  const user = await User.findById(payload.sub);
  if (!user || !user.isActive) {
    return next(new AppError(401, 'This account is unavailable.'));
  }

  req.user = user;
  return next();
}

module.exports = { requireAuthentication };
