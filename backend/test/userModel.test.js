const assert = require('node:assert/strict');
const test = require('node:test');
const User = require('../src/models/User');

test('bootstrap index helper explicitly creates only the named unique partial index', async () => {
  const originalCreateIndex = User.collection.createIndex;
  let received;
  User.collection.createIndex = async (...args) => {
    received = args;
    return 'bootstrapAdmin_1';
  };

  try {
    assert.equal(await User.ensureBootstrapAdminIndex(), 'bootstrapAdmin_1');
    assert.deepEqual(received, [
      { bootstrapAdmin: 1 },
      {
        name: 'bootstrapAdmin_1',
        unique: true,
        partialFilterExpression: { bootstrapAdmin: true }
      }
    ]);
  } finally {
    User.collection.createIndex = originalCreateIndex;
  }
});
