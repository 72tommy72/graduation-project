import pino from 'pino';
import { config } from './env.js';

/**
 * Structured JSON logger. Secrets and credentials are redacted at the logger level so a
 * careless `logger.info({ body })` can never write a password or token to the logs.
 */
export const logger = pino({
  level: config.logLevel,
  base: { service: 'anemia-detection-api', env: config.env },
  timestamp: pino.stdTimeFunctions.isoTime,
  redact: {
    paths: [
      'req.headers.authorization',
      'req.headers.token',
      'req.headers.cookie',
      'res.headers["set-cookie"]',
      '*.password',
      '*.currentPassword',
      '*.confirmPassword',
      '*.refreshToken',
      '*.accessToken',
    ],
    censor: '[REDACTED]',
  },
});
