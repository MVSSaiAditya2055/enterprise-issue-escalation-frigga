const mongoose = require('mongoose');
const { NOTIFICATION_TYPES, SUPPORT_ROLES } = require('../utils/notificationTypes');

// Temporary outbox metadata lives with its source write and is cleared after idempotent delivery.
module.exports = new mongoose.Schema({
  eventKey: { type: String, required: true },
  type: { type: String, enum: NOTIFICATION_TYPES, required: true },
  message: { type: String, required: true, maxlength: 240 },
  recipientIds: {
    type: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
    default: []
  },
  audienceRoles: {
    type: [{ type: String, enum: SUPPORT_ROLES }],
    default: []
  },
  excludedUserId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  createdAt: { type: Date, required: true }
}, { _id: false });
