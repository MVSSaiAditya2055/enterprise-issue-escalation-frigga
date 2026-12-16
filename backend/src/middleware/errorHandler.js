const { operationalLogger } = require('../utils/operationalLogger');

// Return one predictable response shape for validation, authentication, and unexpected API errors.
function errorHandler(error, req, res, next) {
  if (res.headersSent) {
    return next(error);
  }

  const status = error.statusCode
    || (error.type === 'entity.parse.failed' && error.status === 400 ? 400 : 0)
    || (error.name === 'ValidationError' ? 400 : 0)
    || (error.code === 11000 ? 409 : 500);
  const message = error.type === 'entity.parse.failed'
    ? 'The request body contains invalid JSON.'
    : status === 500 ? 'An unexpected server error occurred.' : error.message;
  if (status === 500) {
    operationalLogger.error('http_unexpected_error', error, { statusCode: status });
  }

  return res.status(status).json({
    success: false,
    data: null,
    error: { message }
  });
}

module.exports = errorHandler;
