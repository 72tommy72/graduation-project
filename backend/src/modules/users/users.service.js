import { config } from '../../config/env.js';
import { logger } from '../../config/logger.js';
import { AppError, ErrorCodes } from '../../common/errors/AppError.js';
import { randomToken, sha256 } from '../../common/utils/crypto.js';
import { hashPassword, verifyPassword } from '../../common/utils/password.js';
import { emailLink } from '../../common/utils/links.js';
import { sendEmail, sendEmailInBackground } from '../../common/services/mailer.js';
import {
  emailChangeConfirmationEmail,
  emailChangedNoticeEmail,
  passwordChangedEmail,
} from '../../common/services/email-templates.js';
import { deleteAsset, uploadAvatar } from '../../common/services/media-storage.js';
import { REVOKE_REASONS, Session } from '../auth/session.model.js';
import { revokeUserSessions } from '../auth/token.service.js';
import { Scan } from '../scans/scan.model.js';
import { HEALTH_FIELDS, LEGACY_DEFAULT_AVATAR_ID, PENDING_EMAIL_CHANGE_FIELDS } from './user.constants.js';
import { User } from './user.model.js';
import { assertCurrentDisclaimerVersion } from './disclaimer.js';

const HOUR_MS = 60 * 60 * 1000;

const isEmpty = (value) => value === null || value === undefined || value === '';

/**
 * Only the fields being changed are validated: a v1 record with, say, a height stored in
 * metres must not prevent the user from changing their name.
 */
const saveChanges = (user) => user.save({ validateModifiedOnly: true });

const requirePassword = async (userId, plainPassword) => {
  const withPassword = await User.findById(userId).select('+password');
  if (!withPassword || !(await verifyPassword(plainPassword, withPassword.password))) {
    throw AppError.badRequest('Current password is incorrect', ErrorCodes.WRONG_PASSWORD);
  }
  return withPassword;
};

const deleteAvatarAsset = async (publicId) => {
  if (!publicId || publicId === LEGACY_DEFAULT_AVATAR_ID) return;
  try {
    await deleteAsset(publicId);
  } catch (err) {
    logger.warn({ err, publicId }, 'Could not delete avatar asset');
  }
};

export const updateAccount = async (user, { userName, language }) => {
  if (userName !== undefined) user.userName = userName;
  if (language !== undefined) user.language = language;
  await saveChanges(user);
  return user;
};

/**
 * Records acceptance of the CURRENT disclaimer. The client sends the version it displayed, so
 * a user can never "accept" a text they were not shown.
 */
export const acceptDisclaimer = async (user, { disclaimerVersion }) => {
  assertCurrentDisclaimerVersion(disclaimerVersion);
  user.set('consent', { disclaimerVersion, disclaimerAcceptedAt: new Date() });
  await saveChanges(user);
  return user;
};

/**
 * One validated update path replaces v1's nine copy-pasted change* controllers.
 * `replace: true` (PUT) clears optional fields that were not sent; PATCH only touches the
 * fields present in the body. Empty string / null clears a field.
 */
export const updateHealthProfile = async (user, data, { replace = false } = {}) => {
  for (const field of HEALTH_FIELDS) {
    if (field in data) {
      user.set(field, isEmpty(data[field]) ? undefined : data[field]);
    } else if (replace) {
      user.set(field, undefined);
    }
  }
  await saveChanges(user);
  return user;
};

/**
 * Requires the current password (v1 let anyone holding a token change it), then signs out
 * every other device, cancels any pending email change and notifies the account owner.
 */
export const changePassword = async (user, { currentPassword, password }, { currentSessionId }) => {
  const account = await requirePassword(user._id, currentPassword);
  await User.updateOne(
    { _id: user._id },
    {
      $set: { password: await hashPassword(password), passwordChangedAt: new Date() },
      $unset: PENDING_EMAIL_CHANGE_FIELDS,
    },
  );
  const signedOut = await revokeUserSessions(user._id, REVOKE_REASONS.PASSWORD_CHANGED, {
    exceptSessionId: currentSessionId,
  });
  sendEmailInBackground({
    to: account.email,
    ...passwordChangedEmail({ userName: account.userName, lang: account.language }),
  });
  return { signedOutSessions: signedOut };
};

/**
 * Starts an email change: the new address must be confirmed through a link before it
 * replaces the current one (v1 swapped it immediately, without any proof of ownership).
 */
export const requestEmailChange = async (user, { email, currentPassword }) => {
  await requirePassword(user._id, currentPassword);
  if (email === user.email) {
    throw AppError.badRequest('This is already your email address', 'SAME_EMAIL');
  }
  if (await User.exists({ email })) {
    throw AppError.conflict('Email is already in use', ErrorCodes.EMAIL_IN_USE);
  }

  const token = randomToken(32);
  user.set({
    pendingEmail: email,
    emailChangeTokenHash: sha256(token),
    emailChangeExpiresAt: new Date(Date.now() + config.auth.emailChangeTtlHours * HOUR_MS),
  });
  await saveChanges(user);

  const link = emailLink('confirmEmailChange', token);
  try {
    await sendEmail({
      to: email,
      ...emailChangeConfirmationEmail({
        userName: user.userName,
        link,
        ttlHours: config.auth.emailChangeTtlHours,
        lang: user.language,
      }),
    });
  } catch (err) {
    logger.error({ err, userId: String(user._id) }, 'Email change confirmation failed');
    throw new AppError(
      'Could not send the confirmation email. Try again later.',
      502,
      'EMAIL_DELIVERY_FAILED',
    );
  }
  return user;
};

export const confirmEmailChange = async (token) => {
  const user = await User.findOne({ emailChangeTokenHash: sha256(token) }).select(
    '+emailChangeTokenHash +emailChangeExpiresAt',
  );
  if (!user?.pendingEmail || !user.emailChangeExpiresAt || user.emailChangeExpiresAt < new Date()) {
    throw AppError.badRequest('This link is invalid or has expired', ErrorCodes.INVALID_OR_EXPIRED_LINK);
  }

  const previousEmail = user.email;
  user.set({
    email: user.pendingEmail,
    pendingEmail: undefined,
    emailChangeTokenHash: undefined,
    emailChangeExpiresAt: undefined,
  });
  await saveChanges(user); // the unique index rejects it if the address was taken meanwhile

  // The login identity changed: every device signs in again with the new address.
  await revokeUserSessions(user._id, REVOKE_REASONS.EMAIL_CHANGED);

  sendEmailInBackground({
    to: previousEmail,
    ...emailChangedNoticeEmail({ userName: user.userName, newEmail: user.email, lang: user.language }),
  });
  return user;
};

export const cancelEmailChange = async (user) => {
  user.set({ pendingEmail: undefined, emailChangeTokenHash: undefined, emailChangeExpiresAt: undefined });
  await saveChanges(user);
  return user;
};

export const updateAvatar = async (user, file) => {
  const previousId = user.profileImage?.id;
  const stored = await uploadAvatar(file.buffer, user._id);
  if (previousId && previousId !== stored.id) await deleteAvatarAsset(previousId);
  user.set('profileImage', { url: stored.url, id: stored.id });
  await saveChanges(user);
  return user;
};

export const removeAvatar = async (user) => {
  await deleteAvatarAsset(user.profileImage?.id);
  user.set('profileImage', { url: null, id: null });
  await saveChanges(user);
  return user;
};

/** Deletes the account and all personal/health data linked to it. */
export const deleteAccount = async (user, { password }) => {
  await requirePassword(user._id, password);
  await deleteAvatarAsset(user.profileImage?.id);
  await Promise.all([Scan.deleteMany({ user: user._id }), Session.deleteMany({ user: user._id })]);
  await User.deleteOne({ _id: user._id });
};
