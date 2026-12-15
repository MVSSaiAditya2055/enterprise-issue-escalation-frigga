const assert = require('node:assert/strict');
const test = require('node:test');
const { validateDatabaseIsolation } = require('../src/utils/testDatabaseIsolation');

test('database isolation rejects missing or same-name database configuration', () => {
  assert.throws(() => validateDatabaseIsolation('', 'mongodb://localhost/development'), /cannot be verified/);
  assert.throws(
    () => validateDatabaseIsolation('mongodb://localhost/development', 'mongodb://localhost/development'),
    /different from the development database/
  );
  assert.throws(
    () => validateDatabaseIsolation('mongodb://localhost/ResolveNow', 'mongodb://localhost/resolvenow'),
    /different from the development database/
  );
  assert.throws(
    () => validateDatabaseIsolation('not-a-uri', 'mongodb://localhost/development'),
    /malformed/
  );
  assert.throws(
    () => validateDatabaseIsolation('https://localhost/test', 'mongodb://localhost/development'),
    /valid MongoDB URI/
  );
});

test('database isolation accepts an explicitly distinct test database', () => {
  assert.equal(
    validateDatabaseIsolation('mongodb://localhost/resolvenow_test', 'mongodb://localhost/resolvenow'),
    true
  );
});

test('database isolation honors an explicit dbName URI override', () => {
  assert.throws(
    () => validateDatabaseIsolation(
      'mongodb://localhost/test-path?dbName=development',
      'mongodb://localhost/development'
    ),
    /different from the development database/
  );
});
