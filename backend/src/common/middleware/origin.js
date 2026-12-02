import { config } from '../../config/env.js';
import { AppError } from '../errors/AppError.js';

/**
 * Browser-origin policy, shared by CORS and the CSRF check.
 *
 * Only origins listed explicitly (CORS_ORIGINS / FRONTEND_URL) are "trusted": they get
 * credentialed CORS (cookies) and may call the cookie-authenticated endpoints. A `*` in the
 * list, or the development default of "anything goes", only ever grants NON-credentialed
 * CORS — a wildcard must never be able to use the refresh cookie. `Origin: null` (sandboxed
 * iframes, file://) is never trusted.
 */
const explicitOrigins = () => config.corsOrigins.filter((origin) => origin !== '*');

export const isTrustedOrigin = (origin) =>
  typeof origin === 'string' && origin !== 'null' && explicitOrigins().includes(origin);

const openCors = () =>
  config.corsOrigins.includes('*') || (config.isDevelopment && config.corsOrigins.length === 0);

const COMMON_CORS = {
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Request-Id', 'X-Mock-Result', 'token'],
  exposedHeaders: ['X-Request-Id', 'RateLimit', 'RateLimit-Policy', 'Retry-After', 'Deprecation', 'Link'],
  maxAge: 600,
};

/** Per-request options for the `cors` middleware. */
export const corsOptionsFor = (origin) => {
  if (isTrustedOrigin(origin)) return { ...COMMON_CORS, origin, credentials: true };
  if (origin && origin !== 'null' && openCors()) return { ...COMMON_CORS, origin: '*', credentials: false };
  return { origin: false };
};

const ownOrigin = () => new URL(config.publicBaseUrl).origin;

/**
 * CSRF protection for endpoints that authenticate with the refresh-token cookie
 * (refresh, logout). Browsers always send `Origin` on POST, so a request from a page that is
 * not a trusted origin is refused even if the browser would attach the cookie.
 * Requests without `Origin` (native apps, curl, server-to-server) carry no ambient cookie.
 * The API's own origin comes from PUBLIC_BASE_URL (not the Host header, which proxies rewrite).
 */
export const requireTrustedOrigin = (req, res, next) => {
  const origin = req.get('origin');
  if (!origin) return next();
  if (origin === ownOrigin() || isTrustedOrigin(origin)) return next();
  return next(AppError.forbidden('Request origin is not allowed', 'ORIGIN_NOT_ALLOWED'));
};
