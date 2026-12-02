/**
 * v1 compatibility layer. Every handler delegates to the same services as /api/v2 and only
 * adapts the request/response shape that the original mobile client expects. Security fixes
 * apply here too (sanitized users, current password required, email verification, etc.).
 */
import { AppError, ErrorCodes } from '../../common/errors/AppError.js';
import { toLegacyUser } from '../users/user.serializer.js';
import * as usersService from '../users/users.service.js';
import * as authService from '../auth/auth.service.js';
import { clientContext, respondToEmailLink } from '../auth/auth.controller.js';
import { bodyTokensAllowed } from '../auth/refresh-transport.js';
import { languageFromRequest } from '../../common/utils/language.js';
import * as scansService from '../scans/scans.service.js';
import { SCAN_RESULTS } from '../scans/scan.model.js';
import { mockScenarioFrom } from '../scans/scans.controller.js';
import { hasCurrentConsent } from '../users/disclaimer.js';

const LEGACY_SCAN_MESSAGES = {
  [SCAN_RESULTS.ANEMIA]: 'anemia detected',
  [SCAN_RESULTS.NON_ANEMIA]: 'non-anemia detected',
  [SCAN_RESULTS.INCONCLUSIVE]: 'inconclusive result',
};

export const register = async (req, res) => {
  const { user, created, activationEmailSent } = await authService.register({
    ...req.validated.body,
    language: languageFromRequest(req),
  });
  // v1 answered 200 in both cases.
  res.status(200).json({
    success: true,
    message: created ? 'activate your account' : 'check your email',
    activationEmailSent,
    user: toLegacyUser(user),
  });
};

export const confirmEmail = (req, res) =>
  respondToEmailLink(req, res, () => authService.confirmEmail(req.validated.params.activationCode), {
    pageKind: 'emailConfirmed',
    jsonMessage: 'activated account now you can login',
  });

export const login = async (req, res) => {
  const { tokens } = await authService.login(req.validated.body, clientContext(req));
  res.status(200).json({
    success: true,
    token: tokens.accessToken,
    // Only when /api/v2/auth/refresh accepts body tokens (REFRESH_TOKEN_TRANSPORT body/both).
    ...(bodyTokensAllowed() ? { refreshToken: tokens.refreshToken } : {}),
    expiresIn: tokens.expiresIn,
  });
};

export const forgetPassword = async (req, res) => {
  await authService.forgotPassword(req.validated.body.email);
  res.json({ success: true, message: 'reset password' });
};

export const resetPassword = async (req, res) => {
  const { email, forgetCode, password } = req.validated.body;
  await authService.resetPassword({ email, code: forgetCode, password });
  res.json({ success: true, message: 'Try To Login!' });
};

export const removedGetAllUsers = () => {
  throw new AppError(
    'This endpoint was removed because it exposed every account. Admins can use GET /api/v2/admin/users.',
    410,
    ErrorCodes.GONE,
  );
};

export const detectAnemia = async (req, res) => {
  const { scan, raw } = await scansService.analyzeImage(req.file.buffer, {
    // Like v1, the old app can analyse without an account. A result is only kept in the user's
    // history once they accepted the current disclaimer (in the new app).
    userId: hasCurrentConsent(req.user) ? req.user._id : undefined,
    mockScenario: mockScenarioFrom(req),
  });
  res.json({
    status: 'success',
    message: LEGACY_SCAN_MESSAGES[scan.result],
    result: scan.isAnemic,
    metadata: raw,
  });
};

export const changeName = async (req, res) => {
  const user = await usersService.updateAccount(req.user, { userName: req.validated.body.name });
  res.json({ success: true, message: toLegacyUser(user) });
};

export const changePassword = async (req, res) => {
  await usersService.changePassword(req.user, req.validated.body, { currentSessionId: req.session._id });
  res.json({ success: true, message: toLegacyUser(req.user) });
};

export const changeEmail = async (req, res) => {
  await usersService.requestEmailChange(req.user, req.validated.body);
  res.status(202).json({ success: true, message: 'check your new email to confirm the change' });
};

/** One handler for changeWeight/changeHeight/... — the validated body holds the single field. */
export const changeHealthField = async (req, res) => {
  const user = await usersService.updateHealthProfile(req.user, req.validated.body);
  res.json({ success: true, message: toLegacyUser(user) });
};

export const changeProfileImage = async (req, res) => {
  const user = await usersService.updateAvatar(req.user, req.file);
  res.json({ success: true, user: toLegacyUser(user) });
};

export const submitUserInfo = async (req, res) => {
  const user = await usersService.updateHealthProfile(req.user, req.validated.body);
  res.status(201).json({ success: true, result: toLegacyUser(user), message: 'create data successfully' });
};
