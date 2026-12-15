const assert = require('node:assert/strict');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const test = require('node:test');
const request = require('supertest');
const createApp = require('../src/app');
const User = require('../src/models/User');
const {
  developmentDatabaseName,
  enabled,
  testDatabaseName,
  testUri,
  validateDatabaseIsolation
} = require('../src/utils/testDatabaseIsolation');

test('admin user API enforces access and safe account management', {
  skip: !enabled && 'Set an isolated MONGODB_TEST_URI to run MongoDB-backed admin API tests.'
}, async (t) => {
  const createdIds = [];
  const unique = `${Date.now()}-${Math.random().toString(16).slice(2)}`;
  const secret = process.env.JWT_SECRET;
  assert.ok(secret && secret.length >= 32, 'JWT_SECRET must be configured for database-backed auth tests.');

  async function createUser(role, name) {
    const user = await User.create({
      name,
      email: `${name.toLowerCase()}-${unique}@example.test`,
      passwordHash: await bcrypt.hash('test-password-123', 4),
      role
    });
    createdIds.push(user._id);
    return user;
  }

  function tokenFor(user) {
    return jwt.sign({ sub: user.id, role: user.role }, secret, { expiresIn: '5m' });
  }

  try {
    validateDatabaseIsolation(testUri, process.env.MONGODB_URI);
    await mongoose.connect(testUri);
    assert.equal(mongoose.connection.name.toLowerCase(), testDatabaseName.toLowerCase());
    assert.notEqual(mongoose.connection.name.toLowerCase(), developmentDatabaseName.toLowerCase());
    await User.ensureBootstrapAdminIndex();
    await User.init();
    const admin = await createUser('administrator', 'Admin');
    const secondAdmin = await createUser('administrator', 'SecondAdmin');
    const employee = await createUser('employee', 'Employee');
    const inactiveEmployee = await createUser('employee', 'Inactive');
    await User.updateOne({ _id: inactiveEmployee._id }, { $set: { isActive: false } });

    const app = createApp();
    await t.test('unauthenticated requests receive 401 and non-admin requests receive 403', async () => {
      assert.equal((await request(app).get('/api/admin/users')).status, 401);
      assert.equal((await request(app).get('/api/admin/users').set('Authorization', `Bearer ${tokenFor(employee)}`)).status, 403);
    });

    await t.test('administrator can list users without exposing credentials', async () => {
      const response = await request(app)
        .get('/api/admin/users')
        .set('Authorization', `Bearer ${tokenFor(admin)}`);
      assert.equal(response.status, 200);
      assert.ok(response.body.data.users.some((user) => user.id === employee.id));
      assert.equal(JSON.stringify(response.body).includes('passwordHash'), false);
      assert.equal(JSON.stringify(response.body).includes('test-password-123'), false);

      const details = await request(app)
        .get(`/api/admin/users/${employee.id}`)
        .set('Authorization', `Bearer ${tokenFor(admin)}`);
      assert.equal(details.status, 200);
      assert.equal(details.body.data.user.id, employee.id);
    });

    await t.test('administrator provisions support users and cannot create admins directly', async () => {
      const response = await request(app)
        .post('/api/admin/users')
        .set('Authorization', `Bearer ${tokenFor(admin)}`)
        .send({
          name: 'New Agent',
          email: `new-agent-${unique}@example.test`,
          password: 'agent-password-123',
          role: 'support_agent'
        });
      if (response.body.data?.user?.id) {
        createdIds.push(new mongoose.Types.ObjectId(response.body.data.user.id));
      }
      assert.equal(response.status, 201);
      assert.equal(response.body.data.user.role, 'support_agent');
      assert.equal(JSON.stringify(response.body).includes('passwordHash'), false);

      const forbiddenRole = await request(app)
        .post('/api/admin/users')
        .set('Authorization', `Bearer ${tokenFor(admin)}`)
        .send({
          name: 'Unexpected Admin',
          email: `unexpected-${unique}@example.test`,
          password: 'agent-password-123',
          role: 'administrator'
        });
      assert.equal(forbiddenRole.status, 400);
    });

    await t.test('promotion requires an active user and rejects combined deactivation', async () => {
      const combined = await request(app)
        .patch(`/api/admin/users/${employee.id}`)
        .set('Authorization', `Bearer ${tokenFor(admin)}`)
        .send({ role: 'administrator', isActive: false });
      assert.equal(combined.status, 400);

      const inactivePromotion = await request(app)
        .patch(`/api/admin/users/${inactiveEmployee.id}`)
        .set('Authorization', `Bearer ${tokenFor(admin)}`)
        .send({ role: 'administrator' });
      assert.equal(inactivePromotion.status, 409);

      const promoted = await request(app)
        .patch(`/api/admin/users/${employee.id}`)
        .set('Authorization', `Bearer ${tokenFor(admin)}`)
        .send({ role: 'administrator' });
      assert.equal(promoted.status, 200);
      assert.equal(promoted.body.data.user.role, 'administrator');
      assert.equal(JSON.stringify(promoted.body).includes('passwordHash'), false);
    });

    await t.test('concurrent promotion and deactivation cannot leave an inactive administrator', async () => {
      const raceUser = await createUser('employee', 'Race');
      const headers = { Authorization: `Bearer ${tokenFor(admin)}` };
      const [promotion, deactivation] = await Promise.all([
        request(app).patch(`/api/admin/users/${raceUser.id}`).set(headers).send({ role: 'administrator' }),
        request(app).patch(`/api/admin/users/${raceUser.id}`).set(headers).send({ isActive: false })
      ]);
      assert.equal([promotion.status, deactivation.status].filter((status) => status === 200).length, 1);
      assert.equal([promotion.status, deactivation.status].filter((status) => status === 409).length, 1);
      const finalUser = await User.findById(raceUser._id);
      assert.equal(finalUser.role === 'administrator' && !finalUser.isActive, false);
    });

    await t.test('existing administrators cannot be demoted or deactivated', async () => {
      const [demotion, deactivation] = await Promise.all([
        request(app)
          .patch(`/api/admin/users/${admin.id}`)
          .set('Authorization', `Bearer ${tokenFor(secondAdmin)}`)
          .send({ role: 'employee' }),
        request(app)
          .patch(`/api/admin/users/${admin.id}`)
          .set('Authorization', `Bearer ${tokenFor(admin)}`)
          .send({ isActive: false })
      ]);
      assert.equal(demotion.status, 409);
      assert.equal(deactivation.status, 409);
      assert.equal((await User.findById(admin._id)).isActive, true);
      assert.equal((await User.findById(admin._id)).role, 'administrator');
      assert.equal((await User.findById(secondAdmin._id)).isActive, true);
    });

    await t.test('deactivated accounts cannot use existing tokens', async () => {
      const deactivated = await request(app)
        .patch(`/api/admin/users/${inactiveEmployee.id}`)
        .set('Authorization', `Bearer ${tokenFor(admin)}`)
        .send({ isActive: false });
      assert.equal(deactivated.status, 200);
      const profile = await request(app)
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${tokenFor(inactiveEmployee)}`);
      assert.equal(profile.status, 401);

      await request(app)
        .patch(`/api/admin/users/${inactiveEmployee.id}`)
        .set('Authorization', `Bearer ${tokenFor(admin)}`)
        .send({ isActive: true });
      assert.equal((await request(app)
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${tokenFor(inactiveEmployee)}`)).status, 200);
    });

    await t.test('public registration ignores client-supplied elevated roles', async () => {
      const response = await request(app)
        .post('/api/auth/register')
        .send({
          name: 'Public Employee',
          email: `public-${unique}@example.test`,
          password: 'public-password-123',
          role: 'administrator'
        });
      if (response.body.data?.user?.id) {
        createdIds.push(new mongoose.Types.ObjectId(response.body.data.user.id));
      }
      assert.equal(response.status, 201);
      assert.equal(response.body.data.user.role, 'employee');
      assert.equal(JSON.stringify(response.body).includes('passwordHash'), false);
    });

    await t.test('bootstrap marker unique index prevents a second bootstrap account', async () => {
      await User.create({
        name: 'Bootstrap Marker',
        email: `bootstrap-${unique}@example.test`,
        passwordHash: await bcrypt.hash('bootstrap-pass-123', 4),
        role: 'administrator',
        bootstrapAdmin: true
      }).then((user) => createdIds.push(user._id));
      await assert.rejects(User.create({
        name: 'Second Bootstrap',
        email: `bootstrap-second-${unique}@example.test`,
        passwordHash: await bcrypt.hash('bootstrap-pass-456', 4),
        role: 'administrator',
        bootstrapAdmin: true
      }), { code: 11000 });
    });
  } finally {
    try {
      if (createdIds.length && mongoose.connection.readyState === 1) {
        await User.deleteMany({ _id: { $in: createdIds } });
      }
    } finally {
      await mongoose.disconnect();
    }
  }
});
