const express = require('express');
const slaPolicyController = require('../controllers/slaPolicyController');
const { requireAuthentication } = require('../middleware/auth');
const authorizeRoles = require('../middleware/authorizeRoles');
const asyncHandler = require('../utils/asyncHandler');

const router = express.Router();

router.use(asyncHandler(requireAuthentication), authorizeRoles('administrator'));
router.get('/', asyncHandler(slaPolicyController.listPolicies));
router.patch('/:priority', asyncHandler(slaPolicyController.updatePolicy));

module.exports = router;
