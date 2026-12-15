const cors = require('cors');
const express = require('express');
const authRoutes = require('./routes/authRoutes');
const errorHandler = require('./middleware/errorHandler');

// Configure the HTTP application separately from server startup so it can be tested independently.
function createApp() {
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
  app.use('/api/auth', authRoutes);
  app.use(errorHandler);

  return app;
}

module.exports = createApp;
