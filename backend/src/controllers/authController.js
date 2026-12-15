const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const AppError = require('../utils/AppError');
const { validateLogin, validateRegistration } = require('../utils/validation');

// Expose only safe account fields; credential hashes never leave the authentication module.
function toPublicUser(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role
  };
}

// Issue a signed token only after an active account has been verified.
function createToken(user) {
  return jwt.sign(
    { sub: user.id, role: user.role },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || '1d' }
  );
}

// Create an employee account; clients cannot choose elevated roles during public registration.
async function register(req, res) {
  const validationError = validateRegistration(req.body);
  if (validationError) {
    throw new AppError(400, validationError);
  }

  const email = req.body.email.trim().toLowerCase();
  const existingUser = await User.findOne({ email });
  if (existingUser) {
    throw new AppError(409, 'An account with this email already exists.');
  }

  const passwordHash = await bcrypt.hash(req.body.password, 12);
  const user = await User.create({
    name: req.body.name.trim(),
    email,
    passwordHash,
    role: 'employee'
  });

  return res.status(201).json({
    success: true,
    data: { user: toPublicUser(user), token: createToken(user) },
    error: null
  });
}

// Authenticate an active account with bcrypt and return its profile and signed session token.
async function login(req, res) {
  const validationError = validateLogin(req.body);
  if (validationError) {
    throw new AppError(400, validationError);
  }

  const user = await User.findOne({ email: req.body.email.trim().toLowerCase() })
    .select('+passwordHash');
  const passwordMatches = user && await bcrypt.compare(req.body.password, user.passwordHash);
  if (!passwordMatches || !user.isActive) {
    throw new AppError(401, 'Email or password is incorrect.');
  }

  return res.status(200).json({
    success: true,
    data: { user: toPublicUser(user), token: createToken(user) },
    error: null
  });
}

// Return the current authenticated profile without exposing database-only fields.
async function getProfile(req, res) {
  return res.status(200).json({
    success: true,
    data: { user: toPublicUser(req.user) },
    error: null
  });
}

module.exports = { getProfile, login, register };
