const assert = require('node:assert/strict');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const test = require('node:test');
const request = require('supertest');
const createApp = require('../src/app');
const SlaPolicy = require('../src/models/SlaPolicy');
const User = require('../src/models/User');
const {
  DEFAULT_SLA_POLICIES,
  initializeDefaultPolicies
} = require('../src/services/slaPolicyService');
const {
  developmentDatabaseName,
  enabled,
  testDatabaseName,
  testUri,
  validateDatabaseIsolation
} = require('../src/utils/testDatabaseIsolation');

test('SLA policy API is admin-only and initializes defaults without overwriting edits', {
  skip: !enabled && 'Set an isolated MONGODB_TEST_URI to run MongoDB-backed SLA policy tests.'
}, async () => {
  const createdUserIds = [];
  const unique = `${Date.now()}-${Math.random().toString(16).slice(2)}`;
  const secret = process.env.JWT_SECRET;
  assert.ok(secret && secret.length >= 32, 'JWT_SECRET must be configured for database-backed SLA tests.');

  async function createUser(role, name) {
    const user = await User.create({
      name,
      email: `${name.toLowerCase()}-${unique}@example.test`,
      passwordHash: await bcrypt.hash('sla-policy-test-password', 4),
      role,
      isActive: true
    });
    createdUserIds.push(user._id);
    return user;
  }

  function auth(user) {
    return `Bearer ${jwt.sign({ sub: user.id, role: user.role }, secret, { expiresIn: '5m' })}`;
  }

  try {
    validateDatabaseIsolation(testUri, process.env.MONGODB_URI);
    await mongoose.connect(testUri);
    assert.equal(mongoose.connection.name.toLowerCase(), testDatabaseName.toLowerCase());
    assert.notEqual(mongoose.connection.name.toLowerCase(), developmentDatabaseName.toLowerCase());
    await User.init();
    await initializeDefaultPolicies();
    const policiesBefore = await SlaPolicy.find();
    policiesBefore.sort((left, right) => (
      DEFAULT_SLA_POLICIES.findIndex((policy) => policy.priority === left.priority)
      - DEFAULT_SLA_POLICIES.findIndex((policy) => policy.priority === right.priority)
    ));
    assert.deepEqual(
      policiesBefore.map(({ priority, responseTimeMinutes, resolutionTimeMinutes }) => ({
        priority,
        responseTimeMinutes,
        resolutionTimeMinutes
      })),
      DEFAULT_SLA_POLICIES
    );

    const admin = await createUser('administrator', 'SlaPolicyAdmin');
    const manager = await createUser('support_manager', 'SlaPolicyManager');
    const app = createApp();
    assert.equal((await request(app).get('/api/admin/sla-policies')).status, 401);
    assert.equal((await request(app).get('/api/admin/sla-policies').set('Authorization', auth(manager))).status, 403);

    const listed = await request(app)
      .get('/api/admin/sla-policies')
      .set('Authorization', auth(admin));
    assert.equal(listed.status, 200);
    assert.equal(listed.body.data.policies.length, 4);
    assert.equal(JSON.stringify(listed.body).includes('passwordHash'), false);

    const originalLow = await SlaPolicy.findOne({ priority: 'low' });
    const savedLow = {
      responseTimeMinutes: originalLow.responseTimeMinutes,
      resolutionTimeMinutes: originalLow.resolutionTimeMinutes
    };
    const changed = await request(app)
      .patch('/api/admin/sla-policies/low')
      .set('Authorization', auth(admin))
      .send({
        responseTimeMinutes: 1500,
        resolutionTimeMinutes: 4500,
        expectedVersion: originalLow.__v
      });
    assert.equal(changed.status, 200);
    assert.equal(changed.body.data.policy.version, originalLow.__v + 1);
    assert.equal((await initializeDefaultPolicies()), undefined);
    const preserved = await SlaPolicy.findOne({ priority: 'low' });
    assert.equal(preserved.responseTimeMinutes, 1500);
    assert.equal(preserved.resolutionTimeMinutes, 4500);

    assert.equal((await request(app)
      .patch('/api/admin/sla-policies/low')
      .set('Authorization', auth(admin))
      .send({ responseTimeMinutes: 120, resolutionTimeMinutes: 1440, expectedVersion: originalLow.__v })).status, 409);
    assert.equal((await request(app)
      .patch('/api/admin/sla-policies/urgent')
      .set('Authorization', auth(admin))
      .send({ responseTimeMinutes: 0, resolutionTimeMinutes: 10, expectedVersion: 0 })).status, 400);
    assert.equal((await request(app)
      .patch('/api/admin/sla-policies/other')
      .set('Authorization', auth(admin))
      .send({ responseTimeMinutes: 10, resolutionTimeMinutes: 10, expectedVersion: 0 })).status, 400);

    await SlaPolicy.updateOne({ priority: 'low' }, { $set: savedLow });
    const duplicate = new SlaPolicy({
      priority: 'low',
      responseTimeMinutes: 10,
      resolutionTimeMinutes: 20
    });
    await assert.rejects(duplicate.save(), { code: 11000 });

    await Promise.all([initializeDefaultPolicies(), initializeDefaultPolicies()]);
    assert.equal(await SlaPolicy.countDocuments({}), 4);
  } finally {
    try {
      if (createdUserIds.length && mongoose.connection.readyState === 1) {
        await User.deleteMany({ _id: { $in: createdUserIds } });
      }
    } finally {
      await mongoose.disconnect();
    }
  }
});
