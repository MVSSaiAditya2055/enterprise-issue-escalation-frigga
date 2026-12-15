const express = require('express');
const authController = require('../controllers/authController');
const { requireAuthentication } = require('../middleware/auth');
const asyncHandler = require('../utils/asyncHandler');

const router = express.Router();

// Registration is public but always produces the least-privileged employee role.
router.post('/register', asyncHandler(authController.register));
// Login issues a JWT after password and account-status checks.
router.post('/login', asyncHandler(authController.login));
// The bearer token is resolved to the active account before returning its profile.
router.get('/me', asyncHandler(requireAuthentication), asyncHandler(authController.getProfile));

module.exports = router;
