const bcrypt = require('bcryptjs');
const User = require('../models/User');
const AppError = require('../utils/AppError');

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
async function createSupportUser(details) {
  const passwordHash = await bcrypt.hash(details.password, 12);
  try {
    const user = await User.create({
      name: details.name.trim(),
      email: details.email.trim().toLowerCase(),
      passwordHash,
      role: details.role,
      isActive: true
    });
    return toPublicUser(user);
  } catch (error) {
    if (error.code === 11000) throw new AppError(409, 'An account with this email already exists.');
    throw error;
  }
}

// Atomically exclude administrator targets; active-only filtering prevents promotion racing with deactivation.
async function updateUser(userId, changes) {
  const filter = { _id: userId, role: { $ne: 'administrator' } };
  if (changes.role === 'administrator') filter.isActive = true;

  const user = await User.findOneAndUpdate(filter, { $set: changes }, {
    new: true,
    runValidators: true
  });
  if (user) return toPublicUser(user);

  const existingUser = await User.findById(userId).select('_id role isActive');
  if (!existingUser) throw new AppError(404, 'User not found.');
  if (existingUser.role === 'administrator') {
    throw new AppError(409, 'Administrator accounts cannot be changed through this endpoint.');
  }
  if (changes.role === 'administrator' && !existingUser.isActive) {
    throw new AppError(409, 'Only active accounts can be promoted to administrator.');
  }
  throw new AppError(409, 'The user changed while this update was being applied. Reload and try again.');
}

module.exports = { createSupportUser, getUser, listUsers, toPublicUser, updateUser };
