const mongoose = require('mongoose');
const notificationIntentSchema = require('./notificationIntentSchema');
const auditIntentSchema = require('./auditIntentSchema');

// Keep unbounded conversational growth separate from the ticket's atomic activity history.
const ticketCommentSchema = new mongoose.Schema({
  ticket: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Ticket',
    required: true
  },
  author: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  content: {
    type: String,
    required: true,
    trim: true,
    minlength: 1,
    maxlength: 5000
  },
  visibility: {
    type: String,
    enum: ['public', 'internal'],
    required: true
  },
  createdAt: {
    type: Date,
    required: true,
    default: Date.now,
    immutable: true
  },
  notificationIntent: {
    type: notificationIntentSchema,
    default: undefined
  },
  auditIntent: {
    type: auditIntentSchema,
    default: undefined
  }
}, { versionKey: false });

ticketCommentSchema.index(
  { ticket: 1, createdAt: 1, _id: 1 },
  { name: 'ticket_comment_chronological' }
);
ticketCommentSchema.index(
  { ticket: 1, visibility: 1, createdAt: 1, _id: 1 },
  { name: 'ticket_comment_visibility_chronological' }
);
ticketCommentSchema.index(
  { 'notificationIntent.eventKey': 1 },
  {
    name: 'ticket_comment_pending_notifications',
    partialFilterExpression: { 'notificationIntent.eventKey': { $type: 'string' } }
  }
);
ticketCommentSchema.index(
  { 'auditIntent.eventKey': 1 },
  {
    name: 'ticket_comment_pending_audits',
    partialFilterExpression: { 'auditIntent.eventKey': { $type: 'string' } }
  }
);

ticketCommentSchema.statics.ensureCommentIndexes = async function ensureCommentIndexes() {
  await this.collection.createIndex(
    { ticket: 1, createdAt: 1, _id: 1 },
    { name: 'ticket_comment_chronological' }
  );
  await this.collection.createIndex(
    { ticket: 1, visibility: 1, createdAt: 1, _id: 1 },
    { name: 'ticket_comment_visibility_chronological' }
  );
  await this.collection.createIndex(
    { 'notificationIntent.eventKey': 1 },
    {
      name: 'ticket_comment_pending_notifications',
      partialFilterExpression: { 'notificationIntent.eventKey': { $type: 'string' } }
    }
  );
  await this.collection.createIndex(
    { 'auditIntent.eventKey': 1 },
    {
      name: 'ticket_comment_pending_audits',
      partialFilterExpression: { 'auditIntent.eventKey': { $type: 'string' } }
    }
  );
};

module.exports = mongoose.model('TicketComment', ticketCommentSchema);
