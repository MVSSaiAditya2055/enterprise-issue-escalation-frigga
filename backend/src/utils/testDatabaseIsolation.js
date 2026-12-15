const path = require('node:path');
require('dotenv').config({ path: path.resolve(__dirname, '../../../.env') });

// Compare database names without ever including configured connection strings in errors.
function databaseName(uri) {
  let parsed;
  try {
    parsed = new URL(uri);
  } catch {
    throw new Error('MongoDB test isolation cannot be verified: a database URI is malformed.');
  }
  if (!['mongodb:', 'mongodb+srv:'].includes(parsed.protocol) || !parsed.hostname) {
    throw new Error('MongoDB test isolation cannot be verified: a valid MongoDB URI is required.');
  }
  const name = parsed.searchParams.get('dbName')
    || decodeURIComponent(parsed.pathname.replace(/^\/+/, ''));
  if (!name) throw new Error('MongoDB test isolation cannot be verified: a database name is missing.');
  return name;
}

// Refuse DB tests unless both configured URIs exist and point at different database names.
function validateDatabaseIsolation(testUri, developmentUri) {
  if (!testUri || !developmentUri) {
    throw new Error('MongoDB test isolation cannot be verified without both test and development URIs.');
  }
  if (databaseName(testUri).toLowerCase() === databaseName(developmentUri).toLowerCase()) {
    throw new Error('MongoDB test URI must use a database name different from the development database.');
  }
  return true;
}

const testUri = process.env.MONGODB_TEST_URI;
const developmentUri = process.env.MONGODB_URI;
if (testUri) validateDatabaseIsolation(testUri, developmentUri);

module.exports = {
  enabled: Boolean(testUri),
  testUri,
  testDatabaseName: testUri ? databaseName(testUri) : null,
  developmentDatabaseName: developmentUri ? databaseName(developmentUri) : null,
  validateDatabaseIsolation
};
