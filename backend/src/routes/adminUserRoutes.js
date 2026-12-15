const express = require('express');
const adminUserController = require('../controllers/adminUserController');
const { requireAuthentication } = require('../middleware/auth');
const authorizeRoles = require('../middleware/authorizeRoles');
const asyncHandler = require('../utils/asyncHandler');

const router = express.Router();
// Authentication loads the current active database user before role checks run.
router.use(asyncHandler(requireAuthentication), authorizeRoles('administrator'));

router.get('/users', asyncHandler(adminUserController.listUsers));
router.get('/users/:userId', asyncHandler(adminUserController.getUser));
router.post('/users', asyncHandler(adminUserController.createUser));
router.patch('/users/:userId', asyncHandler(adminUserController.updateUser));

module.exports = router;
