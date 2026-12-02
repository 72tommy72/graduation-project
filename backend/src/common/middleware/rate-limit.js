import { rateLimit, ipKeyGenerator } from 'express-rate-limit';
import { config } from '../../config/env.js';
import { AppError, ErrorCodes } from '../errors/AppError.js';

const MINUTE = 60 * 1000;

/**
 * In-memory store is intentional: the API runs as a single instance. If it is ever scaled
 * horizontally, plug a shared store (e.g. rate-limit-redis) into `store` here — that is the
 * first real use case for Redis in this project.
 */
const createLimiter = ({ windowMs, limit, keyGenerator, message, skipSuccessfulRequests = false }) =>
  rateLimit({
    windowMs,
    limit,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    skipSuccessfulRequests,
    skip: () => !config.rateLimit.enabled,
    ...(keyGenerator ? { keyGenerator } : {}),
    handler: (req, res, next) => next(new AppError(message, 429, ErrorCodes.RATE_LIMITED)),
  });

const ipKey = (req) => ipKeyGenerator(req.ip ?? '');

/** Keyed by IP + target email so one attacker cannot lock everyone out, and vice versa. */
const ipAndEmailKey = (req) => {
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  return `${ipKey(req)}|${email}`;
};

export const globalLimiter = createLimiter({
  windowMs: 15 * MINUTE,
  limit: 300,
  message: 'Too many requests, please slow down',
});

export const loginLimiter = createLimiter({
  windowMs: 15 * MINUTE,
  limit: 10,
  keyGenerator: ipAndEmailKey,
  message: 'Too many login attempts. Try again in a few minutes.',
});

export const emailActionLimiter = createLimiter({
  windowMs: 60 * MINUTE,
  limit: 5,
  keyGenerator: ipAndEmailKey,
  message: 'Too many email requests. Try again later.',
});

/**
 * Caps email-sending endpoints per IP regardless of the target address, so one client cannot
 * burn the SMTP quota (and block everyone's activation/reset emails) by rotating addresses.
 */
export const emailIpLimiter = createLimiter({
  windowMs: 60 * MINUTE,
  limit: 30,
  keyGenerator: ipKey,
  message: 'Too many email requests from this network. Try again later.',
});

/**
 * Endpoints that verify the current password of a logged-in user (change password, change
 * email, delete account). Only failures count.
 */
export const passwordCheckLimiter = createLimiter({
  windowMs: 15 * MINUTE,
  limit: 10,
  skipSuccessfulRequests: true,
  keyGenerator: (req) => `user:${req.user?.id ?? ipKey(req)}`,
  message: 'Too many attempts. Try again in a few minutes.',
});

export const passwordResetLimiter = createLimiter({
  windowMs: 15 * MINUTE,
  limit: 10,
  keyGenerator: ipAndEmailKey,
  message: 'Too many attempts. Try again in a few minutes.',
});

export const refreshLimiter = createLimiter({
  windowMs: 15 * MINUTE,
  limit: 60,
  keyGenerator: ipKey,
  message: 'Too many token refresh requests',
});

/** Scans call a paid third-party model, so they are limited per user (or per IP if anonymous). */
export const scanLimiter = createLimiter({
  windowMs: 60 * MINUTE,
  limit: 30,
  keyGenerator: (req) => (req.user ? `user:${req.user.id}` : `ip:${ipKey(req)}`),
  message: 'Scan limit reached. Try again later.',
});
