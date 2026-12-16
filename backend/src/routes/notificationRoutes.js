const express = require('express');
const notificationController = require('../controllers/notificationController');
const { requireAuthentication } = require('../middleware/auth');
const asyncHandler = require('../utils/asyncHandler');

const router = express.Router();

router.use(asyncHandler(requireAuthentication));
router.get('/unread-count', asyncHandler(notificationController.getUnreadCount));
router.patch('/read-all', asyncHandler(notificationController.markAllRead));
router.get('/', asyncHandler(notificationController.listNotifications));
router.patch('/:notificationId/read', asyncHandler(notificationController.markRead));

module.exports = router;
