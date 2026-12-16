const path = require('node:path');
require('dotenv').config({ path: path.resolve(__dirname, '../../.env') });
const mongoose = require('mongoose');
const createApp = require('./app');
const connectDatabase = require('./config/database');
const { getSlaMonitorInterval } = require('./config/sla');
const Ticket = require('./models/Ticket');
const { createSlaMonitor } = require('./services/slaMonitorService');
const { initializeDefaultPolicies } = require('./services/slaPolicyService');

// Validate required secrets before accepting requests so authentication cannot start insecurely.
async function startServer() {
  if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
    throw new Error('JWT_SECRET must be configured with at least 32 characters.');
  }
  const intervalMs = getSlaMonitorInterval();

  await connectDatabase();
  await Ticket.ensureTicketIndexes();
  await initializeDefaultPolicies();

  const port = Number(process.env.PORT) || 4000;
  const app = createApp();
  const monitor = createSlaMonitor({ intervalMs });
  // Start monitoring only after the database, indexes, and default policies are ready.
  monitor.start();
  const server = app.listen(port, () => {
    console.log(`ResolveNow API listening on port ${port}`);
  });

  let shutdownPromise;
  async function shutdown(signal) {
    if (shutdownPromise) return shutdownPromise;
    shutdownPromise = (async () => {
      console.log(`Stopping ResolveNow API after ${signal}.`);
      await monitor.stop();
      if (server.listening) {
        await new Promise((resolve, reject) => {
          server.close((error) => (error ? reject(error) : resolve()));
        });
      }
      if (mongoose.connection.readyState !== 0) await mongoose.disconnect();
    })();
    return shutdownPromise;
  }
  process.once('SIGINT', () => { void shutdown('SIGINT').catch((error) => {
    console.error('Unable to shut down ResolveNow API cleanly:', error);
    process.exitCode = 1;
  }); });
  process.once('SIGTERM', () => { void shutdown('SIGTERM').catch((error) => {
    console.error('Unable to shut down ResolveNow API cleanly:', error);
    process.exitCode = 1;
  }); });
  return { server, monitor, shutdown };
}

startServer().catch((error) => {
  console.error('Unable to start ResolveNow API:', error.message);
  process.exitCode = 1;
});
