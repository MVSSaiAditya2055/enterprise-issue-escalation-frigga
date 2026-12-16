const AppError = require('../utils/AppError');
const {
  validateNotificationId,
  validateNotificationListQuery
} = require('../utils/validation');
const notificationService = require('../services/notificationService');

async function listNotifications(req, res) {
  const validationError = validateNotificationListQuery(req.query);
  if (validationError) throw new AppError(400, validationError);
  const page = req.query.page === undefined ? 1 : Number(req.query.page);
  const limit = req.query.limit === undefined ? 25 : Number(req.query.limit);
  return res.status(200).json({
    success: true,
    data: await notificationService.listNotifications(req.user, { page, limit }),
    error: null
  });
}

async function getUnreadCount(req, res) {
  return res.status(200).json({
    success: true,
    data: { unreadCount: await notificationService.unreadCount(req.user) },
    error: null
  });
}

async function markRead(req, res) {
  const validationError = validateNotificationId(req.params.notificationId);
  if (validationError) throw new AppError(400, validationError);
  return res.status(200).json({
    success: true,
    data: {
      notification: await notificationService.markNotificationRead(req.user, req.params.notificationId)
    },
    error: null
  });
}

async function markAllRead(req, res) {
  return res.status(200).json({
    success: true,
    data: await notificationService.markAllNotificationsRead(req.user),
    error: null
  });
}

module.exports = { getUnreadCount, listNotifications, markAllRead, markRead };
