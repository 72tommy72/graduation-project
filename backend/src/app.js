import { randomUUID } from 'node:crypto';
import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import { pinoHttp } from 'pino-http';
import swaggerUi from 'swagger-ui-express';
import { config } from './config/env.js';
import { logger } from './config/logger.js';
import { connectDatabase } from './config/database.js';
import { errorHandler, notFoundHandler } from './common/middleware/error-handler.js';
import { globalLimiter } from './common/middleware/rate-limit.js';
import { corsOptionsFor } from './common/middleware/origin.js';
import { apiV2Router } from './routes.js';
import healthRoutes from './modules/health/health.routes.js';
import legacyRoutes from './modules/legacy/legacy.routes.js';
import { openApiSpec } from './docs/openapi.js';

const REQUEST_ID_PATTERN = /^[\w.-]{8,128}$/;
// Email-link tokens travel in the URL path; keep them out of the access log.
const LINK_TOKEN_IN_URL = /(confirm-email(?:-change)?|confirmEmail)\/[^/?#]+/g;
export const safeUrl = (url = '') => url.replace(LINK_TOKEN_IN_URL, '$1/[REDACTED]');

const httpLogger = pinoHttp({
  logger,
  genReqId: (req, res) => {
    const incoming = req.headers['x-request-id'];
    const id = typeof incoming === 'string' && REQUEST_ID_PATTERN.test(incoming) ? incoming : randomUUID();
    res.setHeader('X-Request-Id', id);
    return id;
  },
  customLogLevel: (req, res, err) => {
    if (err || res.statusCode >= 500) return 'error';
    if (res.statusCode >= 400) return 'warn';
    return 'info';
  },
  autoLogging: { ignore: (req) => req.url === '/health' },
  // Compact access log: no request/response headers (they are noisy and may carry secrets).
  serializers: {
    req: (req) => ({
      id: req.id,
      method: req.method,
      url: safeUrl(req.url),
      remoteAddress: req.remoteAddress,
    }),
    res: (res) => ({ statusCode: res.statusCode }),
  },
});

/**
 * Builds the Express app without starting a server, so tests and the serverless entry point
 * can use it directly.
 *
 * @param {{ connectOnRequest?: boolean }} options  connectOnRequest: lazily connect to MongoDB
 *        on the first request (serverless). A long-running server connects before listening.
 */
export const createApp = ({ connectOnRequest = false } = {}) => {
  const app = express();

  app.set('trust proxy', config.trustProxy);
  app.use(httpLogger);
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          // Swagger UI on plain-http localhost breaks if every request is upgraded to https.
          upgradeInsecureRequests: config.isProduction ? [] : null,
        },
      },
    }),
  );
  // Credentialed CORS only for explicitly configured origins (see origin.js).
  app.use(cors((req, callback) => callback(null, corsOptionsFor(req.get('origin')))));
  app.use(express.json({ limit: '100kb' }));
  app.use(cookieParser());

  if (connectOnRequest) {
    app.use(async (req, res, next) => {
      if (req.path !== '/health') await connectDatabase();
      next();
    });
  }

  app.use(healthRoutes);
  app.use(globalLimiter);

  app.get('/', (req, res) => {
    res.json({
      success: true,
      message: `${config.appName} API is running`,
      data: { apiBase: '/api/v2', docs: config.apiDocsEnabled ? '/docs' : null, health: '/health' },
    });
  });

  app.use('/api/v2', apiV2Router());

  if (config.apiDocsEnabled) {
    app.get('/docs.json', (req, res) => res.json(openApiSpec));
    app.use(
      ['/docs', '/swagger-docs'],
      swaggerUi.serve,
      swaggerUi.setup(openApiSpec, { customSiteTitle: `${config.appName} API` }),
    );
  }

  if (config.legacy.enabled) app.use(legacyRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
};
