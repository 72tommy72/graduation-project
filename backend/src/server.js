import { config } from './config/env.js';
import { logger } from './config/logger.js';
import { connectDatabase, disconnectDatabase } from './config/database.js';
import { createApp } from './app.js';

const SHUTDOWN_TIMEOUT_MS = 10_000;

if (config.usedLegacyNames.length) {
  logger.warn(
    { mappings: config.usedLegacyNames },
    'Deprecated environment variable names in use; rename them (see .env.example)',
  );
}

if (config.roboflow.mock) {
  logger.warn(
    'ROBOFLOW_MOCK is on: scan results are SIMULATED, not real model output (development only). ' +
      'Set ROBOFLOW_MOCK=false and ROBOFLOW_API_KEY to use the real models.',
  );
} else if (config.modelProvider === 'local') {
  logger.info({ url: config.localModel.url }, 'Using the local fix4 model (start it with: python ml/server.py)');
} else if (!config.roboflow.apiKey) {
  logger.warn('ROBOFLOW_API_KEY is not set: scans will answer 503 FEATURE_NOT_CONFIGURED');
}
if (config.roboflow.legacyHosts.length) {
  logger.warn(
    { hosts: config.roboflow.legacyHosts },
    'Deprecated Roboflow hosts configured; remove ROBOFLOW_*_MODEL_URL to use https://serverless.roboflow.com',
  );
}

const start = async () => {
  await connectDatabase();
  const app = createApp();

  const server = app.listen(config.port, () => {
    logger.info({ port: config.port }, `${config.appName} API listening`);
  });
  // Longer than the typical 60s idle timeout of load balancers (Render, Nginx, ALB).
  server.keepAliveTimeout = 65_000;
  server.headersTimeout = 66_000;

  let shuttingDown = false;
  const shutdown = (reason, exitCode = 0) => {
    if (shuttingDown) return;
    shuttingDown = true;
    logger.info({ reason }, 'Shutting down gracefully');

    const force = setTimeout(() => {
      logger.error('Forced shutdown after timeout');
      process.exit(1);
    }, SHUTDOWN_TIMEOUT_MS);
    force.unref();

    // Stop accepting connections, let in-flight requests finish, then close the DB pool.
    server.close(async () => {
      try {
        await disconnectDatabase();
      } finally {
        process.exit(exitCode);
      }
    });
    server.closeIdleConnections?.();
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('unhandledRejection', (reason) => {
    logger.fatal({ err: reason }, 'Unhandled promise rejection');
    shutdown('unhandledRejection', 1);
  });
  process.on('uncaughtException', (err) => {
    logger.fatal({ err }, 'Uncaught exception');
    shutdown('uncaughtException', 1);
  });
};

start().catch((err) => {
  logger.fatal({ err }, 'Failed to start the server');
  process.exit(1);
});
