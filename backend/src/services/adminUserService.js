const bcrypt = require('bcryptjs');
const User = require('../models/User');
const AppError = require('../utils/AppError');
const mongoose = require('mongoose');
const { createAuditIntent } = require('../utils/auditEvents');
const { dispatchUserAuditIntents } = require('./auditService');
const { operationalLogger } = require('../utils/operationalLogger');

// Strip credentials and bootstrap-only metadata before a user reaches an API response.
function toPublicUser(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    isActive: user.isActive,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt
  };
}

// Build bounded, escaped filters and return a stable page shape for the administrator table.
async function listUsers(query) {
  const page = Number(query.page || 1);
  const limit = Number(query.limit || 25);
  const filter = {};
  if (query.role) filter.role = query.role;
  if (query.isActive !== undefined) filter.isActive = query.isActive === 'true';
  if (query.search) {
    const escapedSearch = query.search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    filter.$or = [
      { name: { $regex: escapedSearch, $options: 'i' } },
      { email: { $regex: escapedSearch, $options: 'i' } }
    ];
  }

  const [users, total] = await Promise.all([
    User.find(filter).sort({ createdAt: -1, _id: 1 }).skip((page - 1) * limit).limit(limit),
    User.countDocuments(filter)
  ]);
  return {
    users: users.map(toPublicUser),
    pagination: { page, limit, total, pages: Math.ceil(total / limit) }
  };
}

// Retrieve one account through the same safe projection used by list and update operations.
async function getUser(userId) {
  const user = await User.findById(userId);
  if (!user) throw new AppError(404, 'User not found.');
  return toPublicUser(user);
}

// Hash the supplied initial password and create only support roles from the admin endpoint.
async function createSupportUser(details, actor) {
  const passwordHash = await bcrypt.hash(details.password, 12);
  const userId = new mongoose.Types.ObjectId();
  try {
    const user = await User.create({
      _id: userId,
      name: details.name.trim(),
      email: details.email.trim().toLowerCase(),
      passwordHash,
      role: details.role,
      isActive: true,
      auditIntents: [createAuditIntent({
        eventKey: `user:${userId.toString()}:created`,
        action: 'admin.user.created',
        actorType: 'authenticated_user',
        actorId: actor._id,
        resourceType: 'user',
        resourceId: userId,
        changes: [
          { field: 'role', previous: null, next: details.role },
          { field: 'isActive', previous: null, next: true }
        ]
      })]
    });
    try {
      await dispatchUserAuditIntents(user._id);
    } catch (error) {
      operationalLogger.error('user_audit_persistence_deferred', error, {
        resourceType: 'user',
        resourceId: user._id.toString()
      });
    }
    return toPublicUser(user);
  } catch (error) {
    if (error.code === 11000) throw new AppError(409, 'An account with this email already exists.');
    throw error;
  }
}

// Atomically exclude administrator targets; active-only filtering prevents promotion racing with deactivation.
async function updateUser(userId, changes, actor) {
  const currentUser = await User.findById(userId).select('_id role isActive __v');
  if (!currentUser) throw new AppError(404, 'User not found.');
  if (currentUser.role === 'administrator') {
    throw new AppError(409, 'Administrator accounts cannot be changed through this endpoint.');
  }
  if (changes.role === 'administrator' && !currentUser.isActive) {
    throw new AppError(409, 'Only active accounts can be promoted to administrator.');
  }

  const auditIntents = [];
  if (Object.hasOwn(changes, 'role') && changes.role !== currentUser.role) {
    auditIntents.push(createAuditIntent({
      action: 'admin.user.role_changed',
      actorType: 'authenticated_user',
      actorId: actor._id,
      resourceType: 'user',
      resourceId: currentUser._id,
      changes: [{ field: 'role', previous: currentUser.role, next: changes.role }]
    }));
  }
  if (Object.hasOwn(changes, 'isActive') && changes.isActive !== currentUser.isActive) {
    auditIntents.push(createAuditIntent({
      action: changes.isActive ? 'admin.user.activated' : 'admin.user.deactivated',
      actorType: 'authenticated_user',
      actorId: actor._id,
      resourceType: 'user',
      resourceId: currentUser._id,
      changes: [{ field: 'isActive', previous: currentUser.isActive, next: changes.isActive }]
    }));
  }

  const filter = {
    _id: currentUser._id,
    role: currentUser.role,
    isActive: currentUser.isActive,
    __v: Number.isSafeInteger(currentUser.__v) ? currentUser.__v : { $in: [null, 0] }
  };
  if (changes.role === 'administrator') filter.isActive = true;
  const update = { $set: changes, $inc: { __v: 1 } };
  if (auditIntents.length) update.$push = { auditIntents: { $each: auditIntents } };
  const updatedUser = await User.findOneAndUpdate(filter, update, {
    returnDocument: 'after',
    runValidators: true
  });
  if (!updatedUser) {
    throw new AppError(409, 'The user changed while this update was being applied. Reload and try again.');
  }
  if (auditIntents.length) {
    try {
      await dispatchUserAuditIntents(updatedUser._id);
    } catch (error) {
      operationalLogger.error('user_audit_persistence_deferred', error, {
        resourceType: 'user',
        resourceId: updatedUser._id.toString()
      });
    }
  }
  return toPublicUser(updatedUser);
}

module.exports = { createSupportUser, getUser, listUsers, toPublicUser, updateUser };
