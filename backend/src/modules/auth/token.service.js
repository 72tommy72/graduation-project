import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import { Types } from 'mongoose';
import { config } from '../../config/env.js';
import { AppError, ErrorCodes } from '../../common/errors/AppError.js';
import { randomToken, safeEqual } from '../../common/utils/crypto.js';
import { REVOKE_REASONS, Session } from './session.model.js';
import { User } from '../users/user.model.js';

const DAY_MS = 24 * 60 * 60 * 1000;

// Key for refresh-token signatures, derived from the main secret. A database dump alone is
// therefore not enough to mint refresh tokens.
const refreshKey = Buffer.from(
  crypto.hkdfSync('sha256', config.auth.accessSecret, 'anemia-api', 'refresh-tokens', 32),
);

const signAccessToken = (user, session) =>
  jwt.sign({ sid: String(session._id), role: user.role }, config.auth.accessSecret, {
    subject: String(user._id),
    expiresIn: config.auth.accessExpiresIn,
    issuer: config.auth.issuer,
    audience: config.auth.audience,
    algorithm: 'HS256',
  });

/** Verifies signature, algorithm, issuer, audience and expiry. Throws jsonwebtoken errors. */
export const verifyAccessToken = (token) =>
  jwt.verify(token, config.auth.accessSecret, {
    algorithms: ['HS256'],
    issuer: config.auth.issuer,
    audience: config.auth.audience,
  });

// ---- refresh tokens: "<sessionId>.<generation>.<signature>" ------------------------------
const refreshSignature = (sessionId, generation, salt) =>
  crypto.createHmac('sha256', refreshKey).update(`${sessionId}.${generation}.${salt}`).digest('base64url');

const composeRefreshToken = (session, generation) =>
  `${session._id}.${generation}.${refreshSignature(session._id, generation, session.salt)}`;

const parseRefreshToken = (token) => {
  const parts = String(token).split('.');
  if (parts.length !== 3) return null;
  const [sessionId, generationText, signature] = parts;
  const generation = Number(generationText);
  if (!Types.ObjectId.isValid(sessionId) || !Number.isInteger(generation) || generation < 0 || !signature) {
    return null;
  }
  return { sessionId, generation, signature };
};

const invalidRefresh = () =>
  AppError.unauthorized('Invalid or expired refresh token', ErrorCodes.REFRESH_TOKEN_INVALID);
const reusedRefresh = () =>
  AppError.unauthorized('Refresh token has already been used', ErrorCodes.REFRESH_TOKEN_REUSED);

const buildTokenPair = (user, session, generation) => {
  const accessToken = signAccessToken(user, session);
  const { exp, iat } = jwt.decode(accessToken);
  return {
    tokenType: 'Bearer',
    accessToken,
    expiresIn: exp - iat,
    refreshToken: composeRefreshToken(session, generation),
    refreshTokenExpiresAt: session.expiresAt,
  };
};

const clientContext = (ctx = {}) => ({
  userAgent: ctx.userAgent ? String(ctx.userAgent).slice(0, 512) : undefined,
  ip: ctx.ip ? String(ctx.ip).slice(0, 64) : undefined,
});

/** Creates a new session (one per login/device) and returns its token pair. */
export const createSession = async (user, ctx) => {
  const session = await Session.create({
    user: user._id,
    salt: randomToken(24),
    generation: 0,
    expiresAt: new Date(Date.now() + config.auth.refreshTokenTtlDays * DAY_MS),
    ...clientContext(ctx),
  });
  return buildTokenPair(user, session, 0);
};

export const revokeSession = (sessionId, reason, { userId } = {}) =>
  Session.updateOne(
    { _id: sessionId, revokedAt: null, ...(userId ? { user: userId } : {}) },
    { $set: { revokedAt: new Date(), revokedReason: reason } },
  );

const activeUserFor = async (session) => {
  const user = await User.findById(session.user);
  if (!user || !user.isConfirmed) {
    await revokeSession(session._id, REVOKE_REASONS.ACCOUNT_DELETED);
    throw invalidRefresh();
  }
  return user;
};

const withinGrace = (session, now) =>
  Boolean(session.rotatedAt) && now - session.rotatedAt <= config.auth.refreshReuseGraceSeconds * 1000;

/**
 * Refresh-token rotation with reuse detection:
 *  - only the current generation's token rotates the session forward;
 *  - the immediately previous token, within a short grace window, gets the SAME current
 *    tokens the first caller received. That is what several API calls (or tabs) refreshing
 *    at the same moment look like, and it must not log the user out;
 *  - any other older generation means a copy of the token is in use elsewhere, so the session
 *    is revoked for everyone;
 *  - a token whose signature does not verify is simply rejected (it cannot revoke anything).
 */
export const rotateRefreshToken = async (refreshToken, ctx) => {
  const now = new Date();
  const parsed = parseRefreshToken(refreshToken);
  if (!parsed) throw invalidRefresh();

  const session = await Session.findById(parsed.sessionId).select('+salt');
  if (!session || !session.isActive(now)) throw invalidRefresh();

  const expected = refreshSignature(session._id, parsed.generation, session.salt);
  if (!safeEqual(expected, parsed.signature) || parsed.generation > session.generation) {
    throw invalidRefresh();
  }

  if (parsed.generation < session.generation) {
    if (parsed.generation === session.generation - 1 && withinGrace(session, now)) {
      const user = await activeUserFor(session);
      return { user, tokens: buildTokenPair(user, session, session.generation) };
    }
    await revokeSession(session._id, REVOKE_REASONS.REFRESH_REUSE);
    throw reusedRefresh();
  }

  const user = await activeUserFor(session);

  // Compare-and-swap on the generation: of two concurrent rotations, only one moves it.
  const { modifiedCount } = await Session.updateOne(
    { _id: session._id, generation: parsed.generation, revokedAt: null },
    { $inc: { generation: 1 }, $set: { rotatedAt: now, lastUsedAt: now, ...clientContext(ctx) } },
  );
  if (modifiedCount === 1) {
    return { user, tokens: buildTokenPair(user, session, parsed.generation + 1) };
  }

  // Lost the race to a parallel refresh of the same token: hand out the winner's tokens.
  const current = await Session.findById(session._id).select('+salt');
  if (current?.isActive(new Date()) && current.generation === parsed.generation + 1) {
    return { user, tokens: buildTokenPair(user, current, current.generation) };
  }
  throw reusedRefresh();
};

/**
 * Logout without an access token: revokes the session a genuine refresh token belongs to.
 * Any generation of the session is accepted (it proves possession); forged tokens do nothing.
 */
export const revokeByRefreshToken = async (refreshToken) => {
  const parsed = parseRefreshToken(refreshToken);
  if (!parsed) return false;
  const session = await Session.findById(parsed.sessionId).select('+salt');
  if (!session || parsed.generation > session.generation) return false;
  if (!safeEqual(refreshSignature(session._id, parsed.generation, session.salt), parsed.signature)) {
    return false;
  }
  const { modifiedCount } = await revokeSession(session._id, REVOKE_REASONS.LOGOUT);
  return modifiedCount === 1;
};

/** Revokes every active session of a user, optionally keeping the one making the request. */
export const revokeUserSessions = async (userId, reason, { exceptSessionId } = {}) => {
  const filter = { user: userId, revokedAt: null };
  if (exceptSessionId) filter._id = { $ne: exceptSessionId };
  const { modifiedCount } = await Session.updateMany(filter, {
    $set: { revokedAt: new Date(), revokedReason: reason },
  });
  return modifiedCount;
};

export const listActiveSessions = (userId) =>
  Session.find({ user: userId, revokedAt: null, expiresAt: { $gt: new Date() } })
    .sort({ lastUsedAt: -1 })
    .lean();
