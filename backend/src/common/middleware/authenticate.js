import { Types } from 'mongoose';
import { config } from '../../config/env.js';
import { AppError, ErrorCodes } from '../errors/AppError.js';
import { verifyAccessToken } from '../../modules/auth/token.service.js';
import { Session } from '../../modules/auth/session.model.js';
import { User } from '../../modules/users/user.model.js';

/**
 * Reads the access token from `Authorization: Bearer <token>`.
 * For v1 clients it also accepts the old `token` header (optionally prefixed with the old
 * BEARER_TOKEN value) while legacy routes are enabled.
 */
export const extractToken = (req) => {
  const authorization = req.headers.authorization;
  if (typeof authorization === 'string') {
    const [scheme, value] = authorization.trim().split(/\s+/);
    if (scheme?.toLowerCase() === 'bearer' && value) return value;
  }

  const legacy = req.headers.token;
  if (config.legacy.enabled && typeof legacy === 'string' && legacy.trim()) {
    let value = legacy.trim();
    const prefix = config.legacy.tokenPrefix;
    if (prefix && value.startsWith(prefix)) value = value.slice(prefix.length);
    else if (/^bearer\s+/i.test(value)) value = value.replace(/^bearer\s+/i, '');
    return value.trim() || null;
  }
  return null;
};

const JWT_ERROR_NAMES = ['TokenExpiredError', 'JsonWebTokenError', 'NotBeforeError'];

const loadIdentity = async (token) => {
  const payload = verifyAccessToken(token);
  if (!Types.ObjectId.isValid(payload.sub) || !Types.ObjectId.isValid(payload.sid)) {
    throw AppError.unauthorized('Invalid access token', ErrorCodes.TOKEN_INVALID);
  }

  const [session, user] = await Promise.all([
    Session.findById(payload.sid).lean(),
    User.findById(payload.sub),
  ]);

  const sessionValid =
    session && !session.revokedAt && session.expiresAt > new Date() && String(session.user) === payload.sub;
  if (!sessionValid) {
    throw AppError.unauthorized('Session has ended. Please log in again.', ErrorCodes.SESSION_REVOKED);
  }
  if (!user || !user.isConfirmed) {
    throw AppError.unauthorized('Account is no longer available', ErrorCodes.SESSION_REVOKED);
  }
  return { user, session, payload };
};

/**
 * Requires a valid access token bound to an active session. Logging out or changing the
 * password therefore takes effect immediately, not when the JWT expires.
 */
export const authenticate = async (req, res, next) => {
  const token = extractToken(req);
  if (!token) throw AppError.unauthorized('Authentication required', ErrorCodes.TOKEN_MISSING);

  const { user, session, payload } = await loadIdentity(token);
  req.user = user;
  req.session = session;
  req.auth = payload;
  next();
};

/**
 * Attaches the user when a valid token is sent and lets anonymous requests through.
 * `lenient: true` also treats an invalid/expired token as anonymous — used only by the v1
 * `/model` route, which was anonymous in v1 and whose clients cannot refresh tokens.
 */
export const optionalAuthenticate =
  ({ lenient = false } = {}) =>
  async (req, res, next) => {
    const token = extractToken(req);
    if (!token) return next();
    try {
      const { user, session, payload } = await loadIdentity(token);
      req.user = user;
      req.session = session;
      req.auth = payload;
    } catch (err) {
      const isAuthError = err instanceof AppError || JWT_ERROR_NAMES.includes(err?.name);
      if (!lenient || !isAuthError) throw err;
    }
    return next();
  };

/** Role-based access control; must run after `authenticate`. */
export const authorize =
  (...roles) =>
  (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return next(AppError.forbidden());
    }
    return next();
  };
