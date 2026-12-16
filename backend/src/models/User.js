const mongoose = require('mongoose');
const auditIntentSchema = require('./auditIntentSchema');

// Public registration always creates an employee; privileged roles are provisioned by administrators later.
const userSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true,
    trim: true,
    maxlength: 100
  },
  email: {
    type: String,
    required: true,
    unique: true,
    lowercase: true,
    trim: true,
    maxlength: 254
  },
  passwordHash: {
    type: String,
    required: true,
    select: false
  },
  role: {
    type: String,
    enum: ['administrator', 'support_manager', 'support_agent', 'employee'],
    default: 'employee',
    required: true
  },
  isActive: {
    type: Boolean,
    default: true,
    required: true
  },
  bootstrapAdmin: {
    type: Boolean,
    default: false,
    select: false
  },
  auditIntents: {
    type: [auditIntentSchema],
    default: [],
    select: false
  }
}, {
  timestamps: true
});

// Only the one-time CLI bootstrap may claim this marker; the partial unique index makes concurrent bootstraps race safely.
userSchema.index(
  { bootstrapAdmin: 1 },
  {
    name: 'bootstrapAdmin_1',
    unique: true,
    partialFilterExpression: { bootstrapAdmin: true }
  }
);

// Explicitly ensure only the bootstrap marker index, independent of global autoIndex settings.
userSchema.statics.ensureBootstrapAdminIndex = function ensureBootstrapAdminIndex() {
  return this.collection.createIndex(
    { bootstrapAdmin: 1 },
    {
      name: 'bootstrapAdmin_1',
      unique: true,
      partialFilterExpression: { bootstrapAdmin: true }
    }
  );
};

userSchema.index(
  { 'auditIntents.eventKey': 1 },
  {
    name: 'user_pending_audits',
    partialFilterExpression: { 'auditIntents.eventKey': { $type: 'string' } }
  }
);

userSchema.statics.ensureAuditIntentIndexes = function ensureAuditIntentIndexes() {
  return this.collection.createIndex(
    { 'auditIntents.eventKey': 1 },
    {
      name: 'user_pending_audits',
      partialFilterExpression: { 'auditIntents.eventKey': { $type: 'string' } }
    }
  );
};

module.exports = mongoose.model('User', userSchema);
