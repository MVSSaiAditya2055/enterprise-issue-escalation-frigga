const mongoose = require('mongoose');

const activityChangeSchema = new mongoose.Schema({
  field: { type: String, required: true },
  previous: { type: mongoose.Schema.Types.Mixed, default: null },
  next: { type: mongoose.Schema.Types.Mixed, default: null }
}, { _id: false });

const ticketActivitySchema = new mongoose.Schema({
  eventType: {
    type: String,
    enum: ['ticket_created', 'content_updated', 'assigned', 'reassigned', 'status_changed', 'reopened', 'closed'],
    required: true
  },
  actor: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  occurredAt: {
    type: Date,
    required: true,
    default: Date.now
  },
  changes: {
    type: [activityChangeSchema],
    default: []
  }
}, { _id: true });

const ticketSchema = new mongoose.Schema({
  ticketId: {
    type: String,
    required: true,
    immutable: true,
    match: /^RN-[0-9A-HJKMNP-TV-Z]{16}$/
  },
  title: {
    type: String,
    required: true,
    trim: true,
    minlength: 3,
    maxlength: 160
  },
  description: {
    type: String,
    required: true,
    trim: true,
    minlength: 1,
    maxlength: 10000
  },
  category: {
    type: String,
    enum: ['account_access', 'hardware', 'software', 'network', 'other'],
    required: true
  },
  priority: {
    type: String,
    enum: ['low', 'medium', 'high', 'urgent'],
    required: true
  },
  status: {
    type: String,
    enum: ['open', 'assigned', 'in_progress', 'pending', 'resolved', 'closed'],
    default: 'open',
    required: true
  },
  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    immutable: true
  },
  assignee: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    default: null
  },
  activities: {
    type: [ticketActivitySchema],
    default: []
  }
}, {
  timestamps: true
});

ticketSchema.index({ ticketId: 1 }, { name: 'ticketId_unique', unique: true });
ticketSchema.index({ createdAt: -1, _id: -1 }, { name: 'ticket_createdAt_id_desc' });
ticketSchema.index({ createdBy: 1, createdAt: -1, _id: -1 }, { name: 'ticket_creator_createdAt_id_desc' });
ticketSchema.index({ assignee: 1, createdAt: -1, _id: -1 }, { name: 'ticket_assignee_createdAt_id_desc' });

// Explicitly create only this feature's indexes before serving requests, even when autoIndex is disabled.
ticketSchema.statics.ensureTicketIndexes = async function ensureTicketIndexes() {
  await this.collection.createIndex(
    { ticketId: 1 },
    { name: 'ticketId_unique', unique: true }
  );
  await this.collection.createIndex(
    { createdAt: -1, _id: -1 },
    { name: 'ticket_createdAt_id_desc' }
  );
  await this.collection.createIndex(
    { createdBy: 1, createdAt: -1, _id: -1 },
    { name: 'ticket_creator_createdAt_id_desc' }
  );
  await this.collection.createIndex(
    { assignee: 1, createdAt: -1, _id: -1 },
    { name: 'ticket_assignee_createdAt_id_desc' }
  );
};

module.exports = mongoose.model('Ticket', ticketSchema);
