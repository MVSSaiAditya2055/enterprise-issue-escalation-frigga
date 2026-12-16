const express = require('express');
const auditController = require('../controllers/auditController');
const { requireAuthentication } = require('../middleware/auth');
const authorizeRoles = require('../middleware/authorizeRoles');
const asyncHandler = require('../utils/asyncHandler');

const router = express.Router();

router.use(asyncHandler(requireAuthentication), authorizeRoles('administrator'));
router.get('/', asyncHandler(auditController.listAuditRecords));

module.exports = router;
