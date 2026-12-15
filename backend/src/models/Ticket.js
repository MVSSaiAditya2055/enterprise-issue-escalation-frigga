const mongoose = require('mongoose');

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
    enum: ['open', 'in_progress', 'resolved', 'closed'],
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
  }
}, {
  timestamps: true
});

ticketSchema.index({ ticketId: 1 }, { name: 'ticketId_unique', unique: true });
ticketSchema.index({ createdAt: -1, _id: -1 }, { name: 'ticket_createdAt_id_desc' });
ticketSchema.index({ createdBy: 1, createdAt: -1, _id: -1 }, { name: 'ticket_creator_createdAt_id_desc' });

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
};

module.exports = mongoose.model('Ticket', ticketSchema);
