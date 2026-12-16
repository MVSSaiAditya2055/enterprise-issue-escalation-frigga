const jwt = require('jsonwebtoken');
const { getSlaMonitorInterval } = require('./sla');
const { getNotificationDispatchInterval } = require('./notifications');

function validateEnvironment(environment = process.env) {
  const secret = environment.JWT_SECRET;
  if (typeof secret !== 'string' || secret.length < 32) {
    throw new Error('JWT_SECRET must be configured with at least 32 characters.');
  }

  const mongoUri = environment.MONGODB_URI;
  let parsedMongoUri;
  try {
    parsedMongoUri = new URL(mongoUri);
  } catch {
    throw new Error('MONGODB_URI must be a valid MongoDB connection URI.');
  }
  if (!['mongodb:', 'mongodb+srv:'].includes(parsedMongoUri.protocol) || !parsedMongoUri.hostname) {
    throw new Error('MONGODB_URI must use mongodb:// or mongodb+srv:// and include a host.');
  }

  const port = environment.PORT === undefined || environment.PORT === ''
    ? 4000
    : Number(environment.PORT);
  if (!Number.isSafeInteger(port) || port < 1 || port > 65_535) {
    throw new Error('PORT must be an integer between 1 and 65535.');
  }
  if (environment.CLIENT_URL) {
    let clientUrl;
    try {
      clientUrl = new URL(environment.CLIENT_URL);
    } catch {
      throw new Error('CLIENT_URL must be a valid HTTP or HTTPS origin.');
    }
    if (!['http:', 'https:'].includes(clientUrl.protocol)) {
      throw new Error('CLIENT_URL must be a valid HTTP or HTTPS origin.');
    }
  }
  if (environment.JWT_EXPIRES_IN) {
    try {
      jwt.sign({ sub: 'startup-validation' }, secret, { expiresIn: environment.JWT_EXPIRES_IN });
    } catch {
      throw new Error('JWT_EXPIRES_IN must be a valid JWT expiration value.');
    }
  }

  return {
    port,
    slaMonitorIntervalMs: getSlaMonitorInterval(environment),
    notificationDispatchIntervalMs: getNotificationDispatchInterval(environment)
  };
}

module.exports = { validateEnvironment };
