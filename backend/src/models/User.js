const mongoose = require('mongoose');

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
  }
}, {
  timestamps: true
});

module.exports = mongoose.model('User', userSchema);
