import { AppError, ErrorCodes } from '../../common/errors/AppError.js';
import { sendSuccess } from '../../common/utils/response.js';
import { statusPage } from '../../common/services/email-templates.js';
import { toPublicUser } from '../users/user.serializer.js';
import * as usersService from '../users/users.service.js';
import * as authService from './auth.service.js';
import { clearRefreshCookie, presentTokens, readRefreshToken } from './refresh-transport.js';
import { languageFromRequest } from '../../common/utils/language.js';

export const clientContext = (req) => ({ userAgent: req.get('user-agent'), ip: req.ip });

const GENERIC_EMAIL_MESSAGE = 'If an account matches this email, a message has been sent to it.';

export const register = async (req, res) => {
  const body = req.validated.body;
  const { user, created, activationEmailSent } = await authService.register({
    ...body,
    language: body.language ?? languageFromRequest(req),
  });
  sendSuccess(res, {
    status: created ? 201 : 200,
    message: activationEmailSent
      ? 'Account created. Check your email to confirm it.'
      : 'Account created, but the confirmation email could not be sent. Request a new one.',
    data: { user: toPublicUser(user), activationEmailSent },
  });
};

/**
 * API-hosted email links (used when FRONTEND_URL is not set) are opened in a browser, so they
 * get a small localized HTML page; API clients that ask for JSON (or send Accept: *\/*) get JSON.
 * @param {{ pageKind: 'emailConfirmed'|'emailUpdated', jsonMessage: string }} options
 */
export const respondToEmailLink = async (req, res, action, { pageKind, jsonMessage }) => {
  // Browsers ask for HTML; everything else (apps, curl, link scanners with odd Accept
  // headers) gets JSON instead of a 406.
  const wantsHtml = req.accepts(['json', 'html']) === 'html';
  const lang = languageFromRequest(req);
  try {
    const user = await action();
    if (wantsHtml) return res.status(200).send(statusPage({ kind: pageKind, lang }));
    return sendSuccess(res, { message: jsonMessage, data: { user: toPublicUser(user) } });
  } catch (err) {
    if (!wantsHtml || !(err instanceof AppError) || err.statusCode >= 500) throw err;
    return res.status(err.statusCode).send(statusPage({ kind: 'linkInvalid', lang }));
  }
};

export const confirmEmail = (req, res) =>
  respondToEmailLink(req, res, () => authService.confirmEmail(req.validated.params.token), {
    pageKind: 'emailConfirmed',
    jsonMessage: 'Your account is active. You can now log in.',
  });

export const confirmEmailChange = (req, res) =>
  respondToEmailLink(req, res, () => usersService.confirmEmailChange(req.validated.params.token), {
    pageKind: 'emailUpdated',
    jsonMessage: 'Your new email address is confirmed.',
  });

/** Web frontend flow: the email opens a frontend page, which POSTs the token here. */
export const confirmEmailFromApp = async (req, res) => {
  const user = await authService.confirmEmail(req.validated.body.token);
  sendSuccess(res, {
    message: 'Your account is active. You can now log in.',
    data: { user: toPublicUser(user) },
  });
};

export const confirmEmailChangeFromApp = async (req, res) => {
  const user = await usersService.confirmEmailChange(req.validated.body.token);
  sendSuccess(res, {
    message: 'Your new email address is confirmed. Please log in again.',
    data: { user: toPublicUser(user) },
  });
};

export const resendActivation = async (req, res) => {
  await authService.resendActivation(req.validated.body.email);
  sendSuccess(res, { message: GENERIC_EMAIL_MESSAGE });
};

export const login = async (req, res) => {
  // Logging in again from the same browser replaces the session its cookie belongs to.
  const previous = readRefreshToken(req);
  if (previous.token) await authService.logoutWithRefreshToken(previous.token);

  const { user, tokens } = await authService.login(req.validated.body, clientContext(req));
  sendSuccess(res, {
    message: 'Logged in',
    data: { user: toPublicUser(user), tokens: presentTokens(req, res, tokens) },
  });
};

export const refresh = async (req, res) => {
  const { token, source, ambiguous } = readRefreshToken(req);
  if (ambiguous) {
    clearRefreshCookie(res);
    throw AppError.unauthorized(
      'Conflicting refresh cookies; please log in again',
      ErrorCodes.REFRESH_TOKEN_INVALID,
    );
  }
  if (!token) {
    throw AppError.unauthorized('Refresh token is missing', ErrorCodes.REFRESH_TOKEN_INVALID);
  }
  try {
    const { user, tokens } = await authService.refresh(token, clientContext(req));
    sendSuccess(res, {
      message: 'Token refreshed',
      data: { user: toPublicUser(user), tokens: presentTokens(req, res, tokens, source) },
    });
  } catch (err) {
    // A dead cookie is removed so the browser stops sending it.
    if (err instanceof AppError && err.code === ErrorCodes.REFRESH_TOKEN_INVALID) clearRefreshCookie(res);
    throw err;
  }
};

/**
 * Ends the session. Uses the access token and/or the refresh token (cookie or body), so it
 * works even after the access token expired, and a cookie that belongs to a different session
 * than the access token is not left alive. Idempotent; always clears the cookie.
 */
export const logout = async (req, res) => {
  if (req.session) await authService.logout(req.session._id);
  const { token } = readRefreshToken(req);
  if (token) await authService.logoutWithRefreshToken(token);
  clearRefreshCookie(res);
  sendSuccess(res, { message: 'Logged out' });
};

export const logoutAll = async (req, res) => {
  const count = await authService.logoutAll(req.user._id);
  clearRefreshCookie(res);
  sendSuccess(res, { message: 'Logged out from all devices', data: { revokedSessions: count } });
};

export const listSessions = async (req, res) => {
  const sessions = await authService.getSessions(req.user._id, req.session._id);
  sendSuccess(res, { data: { sessions } });
};

export const revokeSession = async (req, res) => {
  await authService.revokeOwnSession(req.user._id, req.validated.params.sessionId);
  sendSuccess(res, { message: 'Session revoked' });
};

export const forgotPassword = async (req, res) => {
  await authService.forgotPassword(req.validated.body.email);
  sendSuccess(res, { message: GENERIC_EMAIL_MESSAGE });
};

export const resetPassword = async (req, res) => {
  await authService.resetPassword(req.validated.body);
  sendSuccess(res, { message: 'Password updated. Please log in with your new password.' });
};
