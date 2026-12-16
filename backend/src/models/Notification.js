const mongoose = require('mongoose');
const { NOTIFICATION_TYPES } = require('../utils/notificationTypes');

// Store only safe, generic event messages; comment text and source intents never enter this collection.
const notificationSchema = new mongoose.Schema({
  recipient: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    immutable: true
  },
  eventKey: {
    type: String,
    required: true,
    immutable: true
  },
  type: {
    type: String,
    enum: NOTIFICATION_TYPES,
    required: true,
    immutable: true
  },
  message: {
    type: String,
    required: true,
    maxlength: 240,
    immutable: true
  },
  ticket: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Ticket',
    required: true,
    immutable: true
  },
  createdAt: {
    type: Date,
    required: true,
    immutable: true
  },
  readAt: {
    type: Date,
    default: null
  }
}, { versionKey: false });

notificationSchema.index(
  { recipient: 1, eventKey: 1 },
  { name: 'notification_recipient_event_unique', unique: true }
);
notificationSchema.index(
  { recipient: 1, createdAt: -1, _id: -1 },
  { name: 'notification_recipient_chronological' }
);
notificationSchema.index(
  { recipient: 1, readAt: 1, createdAt: -1, _id: -1 },
  { name: 'notification_recipient_unread_chronological' }
);

notificationSchema.statics.ensureNotificationIndexes = async function ensureNotificationIndexes() {
  await this.collection.createIndex(
    { recipient: 1, eventKey: 1 },
    { name: 'notification_recipient_event_unique', unique: true }
  );
  await this.collection.createIndex(
    { recipient: 1, createdAt: -1, _id: -1 },
    { name: 'notification_recipient_chronological' }
  );
  await this.collection.createIndex(
    { recipient: 1, readAt: 1, createdAt: -1, _id: -1 },
    { name: 'notification_recipient_unread_chronological' }
  );
};

module.exports = mongoose.model('Notification', notificationSchema);
