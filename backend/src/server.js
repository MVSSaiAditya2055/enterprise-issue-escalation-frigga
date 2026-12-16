const path = require('node:path');
require('dotenv').config({ path: path.resolve(__dirname, '../../.env') });
const mongoose = require('mongoose');
const createApp = require('./app');
const connectDatabase = require('./config/database');
const { validateEnvironment } = require('./config/environment');
const Ticket = require('./models/Ticket');
const TicketComment = require('./models/TicketComment');
const Notification = require('./models/Notification');
const AuditLog = require('./models/AuditLog');
const User = require('./models/User');
const { createSlaMonitor } = require('./services/slaMonitorService');
const { createNotificationDispatcher } = require('./services/notificationDispatcher');
const { createAuditDispatcher } = require('./services/auditDispatcher');
const { initializeDefaultPolicies } = require('./services/slaPolicyService');
const { operationalLogger } = require('./utils/operationalLogger');

const SHUTDOWN_TIMEOUT_MS = 10_000;

async function initializeDatabase(environment) {
  await connectDatabase(environment);
  await Ticket.ensureTicketIndexes();
  await TicketComment.ensureCommentIndexes();
  await Notification.ensureNotificationIndexes();
  await AuditLog.ensureAuditIndexes();
  await User.ensureAuditIntentIndexes();
  await initializeDefaultPolicies();
}

function listen(app, port) {
  return new Promise((resolve, reject) => {
    let server;
    const onError = (error) => {
      server?.removeListener('listening', onListening);
      server?.close();
      server?.closeAllConnections?.();
      reject(error);
    };
    const onListening = () => {
      server.removeListener('error', onError);
      resolve(server);
    };
    server = app.listen(port, onListening);
    server.once('error', onError);
  });
}

function waitUntil(promise, deadline) {
  const remaining = Math.max(1, deadline - Date.now());
  let timer;
  return Promise.race([
    Promise.resolve(promise),
    new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error('Operation exceeded its shutdown deadline.')), remaining);
    })
  ]).finally(() => clearTimeout(timer));
}

async function startServer(overrides = {}) {
  const environment = overrides.environment || process.env;
  const mongooseInstance = overrides.mongooseInstance || mongoose;
  const logger = overrides.logger || operationalLogger;
  const shutdownTimeoutMs = overrides.shutdownTimeoutMs ?? SHUTDOWN_TIMEOUT_MS;
  const initialize = overrides.initializeDatabase || (() => initializeDatabase(environment));
  const createAppFunction = overrides.createApp || createApp;
  const listenFunction = overrides.listen || listen;
  const monitorFactory = overrides.createSlaMonitor || createSlaMonitor;
  const notificationFactory = overrides.createNotificationDispatcher || createNotificationDispatcher;
  const auditFactory = overrides.createAuditDispatcher || createAuditDispatcher;
  const processTarget = overrides.processTarget || process;

  let monitor;
  let notificationDispatcher;
  let auditDispatcher;
  let server;
  let ready = false;

  try {
    const config = validateEnvironment(environment);
    await initialize();

    monitor = monitorFactory({ intervalMs: config.slaMonitorIntervalMs, logger });
    notificationDispatcher = notificationFactory({
      intervalMs: config.notificationDispatchIntervalMs,
      logger
    });
    auditDispatcher = auditFactory({
      intervalMs: config.notificationDispatchIntervalMs,
      logger
    });
    const app = createAppFunction({
      readiness: () => ready && mongooseInstance.connection.readyState === 1
    });

    monitor.start();
    notificationDispatcher.start();
    auditDispatcher.start();
    server = await listenFunction(app, config.port);
    server.on?.('error', (error) => {
      logger.error('http_server_runtime_error', error, { component: 'server' });
    });
    ready = true;
    logger.info('http_server_started', { port: config.port, component: 'server' });

    let shutdownPromise;
    async function shutdown(signal) {
      if (shutdownPromise) return shutdownPromise;
      shutdownPromise = (async () => {
        ready = false;
        const deadline = Date.now() + shutdownTimeoutMs;
        let clean = true;
        logger.info('server_shutdown_started', { signal, component: 'server' });

        const forceExitTimer = setTimeout(() => {
          logger.error('server_shutdown_deadline_exceeded', new Error('Shutdown deadline exceeded.'), {
            signal,
            component: 'server'
          });
          server.closeAllConnections?.();
          processTarget.exit(1);
        }, shutdownTimeoutMs);

        const closePromise = new Promise((resolve, reject) => {
          try {
            if (!server.listening) return resolve();
            server.close((error) => (error ? reject(error) : resolve()));
          } catch (error) {
            reject(error);
          }
        });
        server.closeIdleConnections?.();

        const workerStops = Promise.allSettled([
          monitor,
          notificationDispatcher,
          auditDispatcher
        ].map((worker) => Promise.resolve().then(() => worker.stop()))).then((results) => {
          const failure = results.find((result) => result.status === 'rejected');
          if (failure) throw failure.reason;
        });
        try {
          await waitUntil(Promise.all([closePromise, workerStops]), deadline - Math.ceil(shutdownTimeoutMs / 3));
        } catch (error) {
          clean = false;
          logger.error('server_shutdown_drain_failed', error, { signal, component: 'server' });
          server.closeAllConnections?.();
        }

        try {
          if (mongooseInstance.connection.readyState !== 0) {
            await waitUntil(mongooseInstance.disconnect(), deadline);
          }
        } catch (error) {
          clean = false;
          logger.error('server_database_disconnect_failed', error, {
            signal,
            component: 'database'
          });
        } finally {
          clearTimeout(forceExitTimer);
        }
        if (!clean) {
          processTarget.exitCode = 1;
          processTarget.exit(1);
        }
        else logger.info('server_shutdown_completed', { signal, component: 'server' });
        return { clean };
      })();
      return shutdownPromise;
    }

    processTarget.once('SIGINT', () => {
      void shutdown('SIGINT').catch((error) => {
        logger.error('server_shutdown_failed', error, { signal: 'SIGINT', component: 'server' });
        processTarget.exitCode = 1;
      });
    });
    processTarget.once('SIGTERM', () => {
      void shutdown('SIGTERM').catch((error) => {
        logger.error('server_shutdown_failed', error, { signal: 'SIGTERM', component: 'server' });
        processTarget.exitCode = 1;
      });
    });
    return { server, monitor, notificationDispatcher, auditDispatcher, shutdown };
  } catch (error) {
    ready = false;
    let cleanupFailed = false;
    const cleanupDeadline = Date.now() + shutdownTimeoutMs;
    if (server?.listening) {
      const closePromise = new Promise((resolve) => {
        server.close((closeError) => {
          if (closeError) {
            cleanupFailed = true;
            logger.error('startup_http_cleanup_failed', closeError, { component: 'server' });
          }
          resolve();
        });
      });
      server.closeIdleConnections?.();
      try {
        await waitUntil(closePromise, cleanupDeadline - Math.ceil(shutdownTimeoutMs / 2));
      } catch (cleanupError) {
        cleanupFailed = true;
        logger.error('startup_http_cleanup_deadline_exceeded', cleanupError, { component: 'server' });
        server.closeAllConnections?.();
      }
    }
    const stops = [monitor, notificationDispatcher, auditDispatcher]
      .filter(Boolean)
      .map((worker) => Promise.resolve().then(() => worker.stop()));
    try {
      const results = await waitUntil(Promise.allSettled(stops), cleanupDeadline - Math.ceil(shutdownTimeoutMs / 2));
      const failure = results.find((result) => result.status === 'rejected');
      if (failure) {
        cleanupFailed = true;
        logger.error('startup_worker_cleanup_failed', failure.reason, { component: 'worker' });
      }
    } catch (cleanupError) {
      cleanupFailed = true;
      logger.error('startup_worker_cleanup_deadline_exceeded', cleanupError, { component: 'worker' });
    }
    if (mongooseInstance.connection.readyState !== 0) {
      try {
        await waitUntil(mongooseInstance.disconnect(), cleanupDeadline);
      } catch (disconnectError) {
        cleanupFailed = true;
        logger.error('startup_database_cleanup_failed', disconnectError, { component: 'database' });
      }
    }
    if (cleanupFailed) {
      processTarget.exitCode = 1;
      processTarget.exit(1);
    }
    throw error;
  }
}

if (require.main === module) {
  startServer().catch((error) => {
    operationalLogger.error('server_start_failed', error, { component: 'server' });
    process.exitCode = 1;
  });
}

module.exports = { SHUTDOWN_TIMEOUT_MS, initializeDatabase, listen, startServer, waitUntil };
