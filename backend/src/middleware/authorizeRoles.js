const AppError = require('../utils/AppError');

// Require an already-authenticated database user to hold one of the allowed roles.
function authorizeRoles(...allowedRoles) {
  return function roleAuthorization(req, res, next) {
    if (!req.user) {
      return next(new AppError(401, 'Authentication is required.'));
    }
    if (!allowedRoles.includes(req.user.role)) {
      return next(new AppError(403, 'You do not have permission to access this resource.'));
    }
    return next();
  };
}

module.exports = authorizeRoles;
