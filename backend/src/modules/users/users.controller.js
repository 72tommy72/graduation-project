import { sendSuccess } from '../../common/utils/response.js';
import { HEALTH_CATEGORIES } from './user.constants.js';
import { toPublicUser } from './user.serializer.js';
import { getDisclaimer as getDisclaimerText } from './disclaimer.js';
import { languageFromRequest } from '../../common/utils/language.js';
import * as usersService from './users.service.js';

const userResponse = (res, user, message = 'OK', status = 200) =>
  sendSuccess(res, { status, message, data: { user: toPublicUser(user) } });

export const getMe = (req, res) => userResponse(res, req.user);

export const updateMe = async (req, res) => {
  const user = await usersService.updateAccount(req.user, req.validated.body);
  userResponse(res, user, 'Profile updated');
};

export const getDisclaimer = (req, res) =>
  sendSuccess(res, { data: getDisclaimerText(req.validated.query.lang ?? languageFromRequest(req)) });

export const acceptDisclaimer = async (req, res) => {
  const user = await usersService.acceptDisclaimer(req.user, req.validated.body);
  userResponse(res, user, 'Disclaimer accepted');
};

export const getHealthOptions = (req, res) => sendSuccess(res, { data: { categories: HEALTH_CATEGORIES } });

export const replaceHealthProfile = async (req, res) => {
  const user = await usersService.updateHealthProfile(req.user, req.validated.body, { replace: true });
  userResponse(res, user, 'Health profile saved');
};

export const patchHealthProfile = async (req, res) => {
  const user = await usersService.updateHealthProfile(req.user, req.validated.body);
  userResponse(res, user, 'Health profile updated');
};

export const changePassword = async (req, res) => {
  const result = await usersService.changePassword(req.user, req.validated.body, {
    currentSessionId: req.session._id,
  });
  sendSuccess(res, { message: 'Password changed. Other devices were signed out.', data: result });
};

export const requestEmailChange = async (req, res) => {
  const user = await usersService.requestEmailChange(req.user, req.validated.body);
  sendSuccess(res, {
    status: 202,
    message: 'Check your new inbox to confirm the change.',
    data: { user: toPublicUser(user) },
  });
};

export const cancelEmailChange = async (req, res) => {
  const user = await usersService.cancelEmailChange(req.user);
  userResponse(res, user, 'Pending email change cancelled');
};

export const updateAvatar = async (req, res) => {
  const user = await usersService.updateAvatar(req.user, req.file);
  userResponse(res, user, 'Profile image updated');
};

export const removeAvatar = async (req, res) => {
  const user = await usersService.removeAvatar(req.user);
  userResponse(res, user, 'Profile image removed');
};

export const deleteMe = async (req, res) => {
  await usersService.deleteAccount(req.user, req.validated.body);
  sendSuccess(res, { message: 'Your account and all its data were deleted' });
};
