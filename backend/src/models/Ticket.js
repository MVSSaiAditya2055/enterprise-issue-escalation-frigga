const mongoose = require('mongoose');
const notificationIntentSchema = require('./notificationIntentSchema');
const auditIntentSchema = require('./auditIntentSchema');

const activityChangeSchema = new mongoose.Schema({
  field: { type: String, required: true },
  previous: { type: mongoose.Schema.Types.Mixed, default: null },
  next: { type: mongoose.Schema.Types.Mixed, default: null }
}, { _id: false });

const ticketActivitySchema = new mongoose.Schema({
  eventType: {
    type: String,
    enum: [
      'ticket_created',
      'content_updated',
      'assigned',
      'reassigned',
      'status_changed',
      'reopened',
      'closed',
      'response_sla_breached',
      'resolution_sla_breached',
      'ticket_escalated'
    ],
    required: true
  },
  actorType: {
    type: String,
    enum: ['user', 'system'],
    default: 'user',
    required: true
  },
  actor: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    default: null,
    required() {
      return this.actorType === 'user';
    }
  },
  occurredAt: {
    type: Date,
    required: true,
    default: Date.now
  },
  changes: {
    type: [activityChangeSchema],
    default: []
  },
  notificationIntent: {
    type: notificationIntentSchema,
    default: undefined
  },
  auditIntent: {
    type: auditIntentSchema,
    default: undefined
  }
}, { _id: true });

const slaBreachSchema = new mongoose.Schema({
  deadlineAt: { type: Date, required: true },
  detectedAt: { type: Date, required: true }
}, { _id: false });

const resolutionCycleSchema = new mongoose.Schema({
  cycleNumber: { type: Number, required: true, min: 1 },
  startedAt: { type: Date, required: true },
  deadlineAt: { type: Date, required: true },
  resolvedAt: { type: Date, default: null },
  breach: { type: slaBreachSchema, default: null }
}, { _id: false });

const slaEscalationSchema = new mongoose.Schema({
  reason: { type: String, enum: ['response', 'resolution'], required: true },
  cycleNumber: { type: Number, default: null },
  deadlineAt: { type: Date, required: true },
  detectedAt: { type: Date, required: true },
  escalatedAt: { type: Date, required: true }
}, { _id: false });

const ticketSlaSchema = new mongoose.Schema({
  policySnapshot: {
    priority: { type: String, enum: ['low', 'medium', 'high', 'urgent'], required: true },
    responseTimeMinutes: { type: Number, required: true },
    resolutionTimeMinutes: { type: Number, required: true },
    policyVersion: { type: Number, required: true },
    capturedAt: { type: Date, required: true }
  },
  responseDeadlineAt: { type: Date, required: true },
  firstResponseAt: { type: Date, default: null },
  responseBreach: { type: slaBreachSchema, default: null },
  resolutionCycles: { type: [resolutionCycleSchema], default: [] },
  escalations: { type: [slaEscalationSchema], default: [] }
}, { _id: false });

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
  },
  sla: {
    type: ticketSlaSchema,
    default: undefined
  }
}, {
  timestamps: true
});

ticketSchema.index({ ticketId: 1 }, { name: 'ticketId_unique', unique: true });
ticketSchema.index({ createdAt: -1, _id: -1 }, { name: 'ticket_createdAt_id_desc' });
ticketSchema.index({ updatedAt: -1, createdAt: -1, _id: -1 }, { name: 'ticket_updatedAt_createdAt_id_desc' });
ticketSchema.index({ createdBy: 1, createdAt: -1, _id: -1 }, { name: 'ticket_creator_createdAt_id_desc' });
ticketSchema.index({ createdBy: 1, updatedAt: -1, createdAt: -1, _id: -1 }, { name: 'ticket_creator_updatedAt_createdAt_id_desc' });
ticketSchema.index({ assignee: 1, createdAt: -1, _id: -1 }, { name: 'ticket_assignee_createdAt_id_desc' });
ticketSchema.index({ assignee: 1, updatedAt: -1, createdAt: -1, _id: -1 }, { name: 'ticket_assignee_updatedAt_createdAt_id_desc' });
ticketSchema.index(
  { status: 1, 'sla.responseDeadlineAt': 1 },
  {
    name: 'ticket_sla_response_due',
    partialFilterExpression: { 'sla.responseDeadlineAt': { $type: 'date' } }
  }
);
ticketSchema.index(
  { status: 1, 'sla.resolutionCycles.deadlineAt': 1 },
  {
    name: 'ticket_sla_resolution_due',
    partialFilterExpression: { 'sla.resolutionCycles.deadlineAt': { $type: 'date' } }
  }
);
ticketSchema.index(
  { 'activities.notificationIntent.eventKey': 1 },
  {
    name: 'ticket_pending_notifications',
    partialFilterExpression: { 'activities.notificationIntent.eventKey': { $type: 'string' } }
  }
);
ticketSchema.index(
  { 'activities.auditIntent.eventKey': 1 },
  {
    name: 'ticket_pending_audits',
    partialFilterExpression: { 'activities.auditIntent.eventKey': { $type: 'string' } }
  }
);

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
    { updatedAt: -1, createdAt: -1, _id: -1 },
    { name: 'ticket_updatedAt_createdAt_id_desc' }
  );
  await this.collection.createIndex(
    { createdBy: 1, createdAt: -1, _id: -1 },
    { name: 'ticket_creator_createdAt_id_desc' }
  );
  await this.collection.createIndex(
    { createdBy: 1, updatedAt: -1, createdAt: -1, _id: -1 },
    { name: 'ticket_creator_updatedAt_createdAt_id_desc' }
  );
  await this.collection.createIndex(
    { assignee: 1, createdAt: -1, _id: -1 },
    { name: 'ticket_assignee_createdAt_id_desc' }
  );
  await this.collection.createIndex(
    { assignee: 1, updatedAt: -1, createdAt: -1, _id: -1 },
    { name: 'ticket_assignee_updatedAt_createdAt_id_desc' }
  );
  await this.collection.createIndex(
    { status: 1, 'sla.responseDeadlineAt': 1 },
    {
      name: 'ticket_sla_response_due',
      partialFilterExpression: { 'sla.responseDeadlineAt': { $type: 'date' } }
    }
  );
  await this.collection.createIndex(
    { status: 1, 'sla.resolutionCycles.deadlineAt': 1 },
    {
      name: 'ticket_sla_resolution_due',
      partialFilterExpression: { 'sla.resolutionCycles.deadlineAt': { $type: 'date' } }
    }
  );
  await this.collection.createIndex(
    { 'activities.notificationIntent.eventKey': 1 },
    {
      name: 'ticket_pending_notifications',
      partialFilterExpression: { 'activities.notificationIntent.eventKey': { $type: 'string' } }
    }
  );
  await this.collection.createIndex(
    { 'activities.auditIntent.eventKey': 1 },
    {
      name: 'ticket_pending_audits',
      partialFilterExpression: { 'activities.auditIntent.eventKey': { $type: 'string' } }
    }
  );
};

module.exports = mongoose.model('Ticket', ticketSchema);
