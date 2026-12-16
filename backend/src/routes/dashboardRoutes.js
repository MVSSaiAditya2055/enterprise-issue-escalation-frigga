const express = require('express');
const dashboardController = require('../controllers/dashboardController');
const { requireAuthentication } = require('../middleware/auth');
const asyncHandler = require('../utils/asyncHandler');

const router = express.Router();

router.use(asyncHandler(requireAuthentication));
router.get('/', asyncHandler(dashboardController.getDashboard));

module.exports = router;
