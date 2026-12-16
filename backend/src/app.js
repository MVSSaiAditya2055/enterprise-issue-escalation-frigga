const cors = require('cors');
const express = require('express');
const authRoutes = require('./routes/authRoutes');
const auditRoutes = require('./routes/auditRoutes');
const adminUserRoutes = require('./routes/adminUserRoutes');
const slaPolicyRoutes = require('./routes/slaPolicyRoutes');
const ticketRoutes = require('./routes/ticketRoutes');
const notificationRoutes = require('./routes/notificationRoutes');
const dashboardRoutes = require('./routes/dashboardRoutes');
const errorHandler = require('./middleware/errorHandler');
const AppError = require('./utils/AppError');
const mongoose = require('mongoose');

// Configure the HTTP application separately from server startup so it can be tested independently.
function createApp({ readiness = () => mongoose.connection.readyState === 1 } = {}) {
  const app = express();

  app.use(cors({
    origin: process.env.CLIENT_URL || 'http://localhost:5173'
  }));
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (req, res) => {
    res.status(200).json({
      success: true,
      data: { status: 'ok' },
      error: null
    });
  });
  app.get('/api/ready', (req, res) => {
    const ready = readiness();
    return res.status(ready ? 200 : 503).json({
      success: ready,
      data: { status: ready ? 'ready' : 'not_ready' },
      error: ready ? null : { message: 'The service is not ready.' }
    });
  });
  app.use('/api/auth', authRoutes);
  app.use('/api/admin/audit-logs', auditRoutes);
  app.use('/api/admin/sla-policies', slaPolicyRoutes);
  app.use('/api/admin', adminUserRoutes);
  app.use('/api/tickets', ticketRoutes);
  app.use('/api/dashboard', dashboardRoutes);
  app.use('/api/notifications', notificationRoutes);
  // Keep API misses in the documented JSON envelope instead of Express's default HTML 404.
  app.use('/api', (req, res, next) => {
    next(new AppError(404, 'The requested API endpoint was not found.'));
  });
  app.use(errorHandler);

  return app;
}

module.exports = createApp;
