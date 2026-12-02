import { config } from '../../config/env.js';
import { logger } from '../../config/logger.js';
import { AppError, ErrorCodes } from '../../common/errors/AppError.js';
import { hashCode, numericCode, randomToken, safeEqual, sha256 } from '../../common/utils/crypto.js';
import { hashPassword, needsRehash, verifyPassword } from '../../common/utils/password.js';
import { emailLink } from '../../common/utils/links.js';
import { assertCurrentDisclaimerVersion, DISCLAIMER_VERSION } from '../users/disclaimer.js';
import { sendEmail, sendEmailInBackground } from '../../common/services/mailer.js';
import {
  activationEmail,
  passwordChangedEmail,
  passwordResetCodeEmail,
} from '../../common/services/email-templates.js';
import { User } from '../users/user.model.js';
import { PENDING_EMAIL_CHANGE_FIELDS } from '../users/user.constants.js';
import { REVOKE_REASONS } from './session.model.js';
import {
  createSession,
  listActiveSessions,
  revokeByRefreshToken,
  revokeSession,
  revokeUserSessions,
  rotateRefreshToken,
} from './token.service.js';

const HOUR_MS = 60 * 60 * 1000;
const MINUTE_MS = 60 * 1000;
const RESET_CODES_PER_HOUR = 3;

const invalidLink = () =>
  AppError.badRequest('This link is invalid or has expired', ErrorCodes.INVALID_OR_EXPIRED_LINK);
const invalidCode = () =>
  AppError.badRequest('The code is invalid or has expired', ErrorCodes.INVALID_OR_EXPIRED_CODE);

/** The code is bound to the account it was issued for (fixes v1's cross-account reset). */
const resetCodeHash = (userId, code) => hashCode(`${userId}:${code}`);

const newActivation = () => {
  const token = randomToken(32);
  return {
    token,
    hash: sha256(token),
    expiresAt: new Date(Date.now() + config.auth.activationTtlHours * HOUR_MS),
  };
};

const sendActivationEmail = async (user, token, lang = user.language) => {
  const link = emailLink('confirmEmail', token);
  try {
    return await sendEmail({
      to: user.email,
      ...activationEmail({
        userName: user.userName,
        link,
        ttlHours: config.auth.activationTtlHours,
        lang,
      }),
    });
  } catch (err) {
    logger.error({ err, userId: String(user._id) }, 'Activation email failed');
    return false;
  }
};

/**
 * Creates the account. For an email that already has an UNCONFIRMED account, v1 behaviour is
 * kept: a new activation link is sent (in the language of this request) and nothing else
 * changes — an unauthenticated request never alters an existing account, including its
 * password, language or recorded consent (the owner accepts the disclaimer after logging in).
 * Confirmed accounts cannot be registered again.
 */
export const register = async ({
  userName,
  email,
  password,
  language,
  acceptedDisclaimer,
  disclaimerVersion,
}) => {
  if (disclaimerVersion !== undefined) assertCurrentDisclaimerVersion(disclaimerVersion);
  const existing = await User.findOne({ email });
  if (existing?.isConfirmed) {
    throw AppError.conflict('An account with this email already exists', ErrorCodes.EMAIL_IN_USE);
  }

  const activation = newActivation();
  let user = existing;
  if (existing) {
    await User.updateOne(
      { _id: existing._id },
      { $set: { activationTokenHash: activation.hash, activationExpiresAt: activation.expiresAt } },
    );
  } else {
    user = await User.create({
      userName,
      email,
      password: await hashPassword(password),
      language,
      // v2 clients must accept the disclaimer to register; legacy v1 clients cannot, and are
      // asked to accept it before their first scan in the new app.
      ...(acceptedDisclaimer
        ? { consent: { disclaimerVersion: DISCLAIMER_VERSION, disclaimerAcceptedAt: new Date() } }
        : {}),
      activationTokenHash: activation.hash,
      activationExpiresAt: activation.expiresAt,
    });
  }

  const activationEmailSent = await sendActivationEmail(user, activation.token, language ?? user.language);
  return { user, created: !existing, activationEmailSent };
};

/*
 * Note on writes below: flows that touch one or two fields use targeted `updateOne` calls
 * instead of `document.save()`. Mongoose re-validates every loaded field on save, and records
 * written by v1 may hold values outside the v2 limits — that must never block a login or a
 * password reset.
 */

export const confirmEmail = async (token) => {
  const user = await User.findOne({ activationTokenHash: sha256(token) }).select('+activationExpiresAt');
  // Links issued by v1 have no expiry date; the migration gives them one.
  if (!user || (user.activationExpiresAt && user.activationExpiresAt < new Date())) {
    throw invalidLink();
  }
  await User.updateOne(
    { _id: user._id },
    { $set: { isConfirmed: true }, $unset: { activationTokenHash: 1, activationExpiresAt: 1 } },
  );
  return User.findById(user._id);
};

/**
 * Always answers the same way, and the email is sent in the background so the response time
 * does not reveal whether the address is registered.
 */
export const resendActivation = async (email) => {
  const user = await User.findOne({ email });
  if (!user || user.isConfirmed) return;
  const activation = newActivation();
  await User.updateOne(
    { _id: user._id },
    { $set: { activationTokenHash: activation.hash, activationExpiresAt: activation.expiresAt } },
  );
  sendActivationEmail(user, activation.token);
};

export const login = async ({ email, password }, ctx) => {
  const user = await User.findOne({ email }).select('+password');
  const passwordMatches = await verifyPassword(password, user?.password);

  // Same status and message for "no such user" and "wrong password" (v1 returned 404 for both,
  // with different messages, which revealed which emails are registered).
  if (!user || !passwordMatches) {
    throw AppError.unauthorized('Invalid email or password', ErrorCodes.INVALID_CREDENTIALS);
  }
  if (!user.isConfirmed) {
    throw AppError.forbidden('Please confirm your email before logging in', ErrorCodes.ACCOUNT_NOT_CONFIRMED);
  }

  const now = new Date();
  const $set = { lastLoginAt: now };
  if (needsRehash(user.password)) $set.password = await hashPassword(password);
  await User.updateOne({ _id: user._id }, { $set });
  user.lastLoginAt = now;

  const tokens = await createSession(user, ctx);
  return { user, tokens };
};

export const refresh = (refreshToken, ctx) => rotateRefreshToken(refreshToken, ctx);

export const logout = (sessionId) => revokeSession(sessionId, REVOKE_REASONS.LOGOUT);

export const logoutWithRefreshToken = (refreshToken) => revokeByRefreshToken(refreshToken);

export const logoutAll = (userId) => revokeUserSessions(userId, REVOKE_REASONS.LOGOUT_ALL);

export const getSessions = async (userId, currentSessionId) => {
  const sessions = await listActiveSessions(userId);
  return sessions.map((s) => ({
    id: String(s._id),
    userAgent: s.userAgent ?? null,
    ip: s.ip ?? null,
    createdAt: s.createdAt,
    lastUsedAt: s.lastUsedAt,
    expiresAt: s.expiresAt,
    current: String(s._id) === String(currentSessionId),
  }));
};

/** Owner-scoped: a user can only end their own sessions (no IDOR on session ids). */
export const revokeOwnSession = async (userId, sessionId) => {
  const { modifiedCount } = await revokeSession(sessionId, REVOKE_REASONS.LOGOUT, { userId });
  if (modifiedCount !== 1) throw AppError.notFound('Session not found');
};

/**
 * Issues a 6-digit reset code for confirmed accounts. The response is identical whether or
 * not the email exists, and the email is sent in the background (uniform response time).
 * At most RESET_CODES_PER_HOUR codes per account per hour: together with the 5 attempts per
 * code this caps guessing per account no matter how many IP addresses are used.
 */
export const forgotPassword = async (email) => {
  const user = await User.findOne({ email, isConfirmed: true }).select('+resetRequests');
  if (!user) return;

  const now = Date.now();
  const windowStart = user.resetRequests?.windowStart?.getTime?.() ?? 0;
  const inWindow = now - windowStart < HOUR_MS;
  const issuedInWindow = inWindow ? (user.resetRequests?.count ?? 0) : 0;
  if (issuedInWindow >= RESET_CODES_PER_HOUR) return;

  const code = numericCode(6);
  await User.updateOne(
    { _id: user._id },
    {
      $set: {
        passwordReset: {
          codeHash: resetCodeHash(user._id, code),
          expiresAt: new Date(now + config.auth.resetCodeTtlMinutes * MINUTE_MS),
          attempts: 0,
        },
        resetRequests: {
          windowStart: inWindow ? new Date(windowStart) : new Date(now),
          count: issuedInWindow + 1,
        },
      },
    },
  );

  sendEmailInBackground({
    to: user.email,
    ...passwordResetCodeEmail({
      userName: user.userName,
      code,
      ttlMinutes: config.auth.resetCodeTtlMinutes,
      lang: user.language,
    }),
  });
};

/**
 * Verifies the code for THIS email's account only, with a hard cap on attempts per code.
 * The attempt counter is incremented atomically before comparing, so parallel guesses cannot
 * exceed the cap. On success: every session is revoked and any pending email change is
 * cancelled (it may have been started by whoever knew the old password).
 */
export const resetPassword = async ({ email, code, password }) => {
  const { modifiedCount } = await User.updateOne(
    {
      email,
      'passwordReset.expiresAt': { $gt: new Date() },
      'passwordReset.attempts': { $lt: config.auth.resetCodeMaxAttempts },
    },
    { $inc: { 'passwordReset.attempts': 1 } },
  );
  if (modifiedCount !== 1) throw invalidCode();

  const user = await User.findOne({ email }).select('+passwordReset');
  if (!user?.passwordReset || !safeEqual(resetCodeHash(user._id, code), user.passwordReset.codeHash)) {
    throw invalidCode();
  }

  await User.updateOne(
    { _id: user._id },
    {
      $set: { password: await hashPassword(password), passwordChangedAt: new Date() },
      $unset: { passwordReset: 1, ...PENDING_EMAIL_CHANGE_FIELDS },
    },
  );
  await revokeUserSessions(user._id, REVOKE_REASONS.PASSWORD_RESET);

  sendEmailInBackground({
    to: user.email,
    ...passwordChangedEmail({ userName: user.userName, lang: user.language }),
  });
  return user;
};
