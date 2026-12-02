import Joi from 'joi';
import { LANGUAGES } from '../users/user.constants.js';

export const emailField = () => Joi.string().trim().lowercase().max(254).email();

/**
 * Password policy for NEW passwords. v1 accepted 3-character alphanumeric passwords and
 * rejected special characters; existing passwords still work at login (see loginPassword).
 * bcrypt only uses the first 72 bytes, hence the upper bound.
 */
export const newPasswordField = () =>
  Joi.string()
    .min(8)
    .max(72)
    .pattern(/[A-Za-z]/, 'letter')
    .pattern(/\d/, 'number')
    .messages({
      'string.pattern.name': 'password must contain at least one {#name}',
      'string.min': 'password must be at least 8 characters long',
    });

export const confirmPasswordField = () =>
  Joi.string().valid(Joi.ref('password')).messages({ 'any.only': 'passwords do not match' });

/** Letters from any language (Arabic names included), digits, spaces and . _ - */
export const userNameField = () =>
  Joi.string()
    .trim()
    .min(3)
    .max(30)
    .pattern(/^[\p{L}\p{N} ._-]+$/u)
    .messages({ 'string.pattern.base': 'userName may only contain letters, numbers, spaces and . _ -' });

const loginPassword = Joi.string().min(1).max(128);
const linkToken = Joi.string().trim().min(16).max(256);
const resetCode = Joi.string()
  .trim()
  .pattern(/^\d{6}$/)
  .messages({ 'string.pattern.base': 'code must be 6 digits' });

const registerFields = {
  userName: userNameField().required(),
  email: emailField().required(),
  password: newPasswordField().required(),
  confirmPassword: confirmPasswordField().required(),
};

export const languageField = () => Joi.string().valid(...LANGUAGES);

/** v2: the medical disclaimer must be accepted to create an account; language is optional. */
export const registerSchema = {
  body: Joi.object({
    ...registerFields,
    acceptedDisclaimer: Joi.boolean().valid(true).required().messages({
      'any.only': 'acceptedDisclaimer must be true',
      'any.required': 'acceptedDisclaimer is required',
    }),
    // The version of the text that was displayed (GET /users/disclaimer). Optional, but when
    // sent, an outdated version is refused so consent is never recorded for unseen text.
    disclaimerVersion: Joi.string().trim().max(40),
    language: languageField(),
  }),
};

/** v1 body shape (the original app has no disclaimer checkbox). */
export const legacyRegisterSchema = { body: Joi.object(registerFields) };

export const linkTokenSchema = { params: Joi.object({ token: linkToken.required() }) };

/** Same token, sent by the web frontend in a POST body. */
export const linkTokenBodySchema = { body: Joi.object({ token: linkToken.required() }) };

export const emailOnlySchema = { body: Joi.object({ email: emailField().required() }) };

export const loginSchema = {
  body: Joi.object({
    email: emailField().required(),
    password: loginPassword.required(),
  }),
};

/** The refresh token comes from the httpOnly cookie (web) or the body (native apps). */
export const refreshSchema = {
  body: Joi.object({ refreshToken: Joi.string().trim().min(20).max(256) }),
};

export const resetPasswordSchema = {
  body: Joi.object({
    email: emailField().required(),
    code: resetCode.required(),
    password: newPasswordField().required(),
    confirmPassword: confirmPasswordField().required(),
  }),
};

/** v1 body shape for PATCH /auth/resetPassword (forgetCode instead of code). */
export const legacyResetPasswordSchema = {
  body: Joi.object({
    email: emailField().required(),
    forgetCode: resetCode.required(),
    password: newPasswordField().required(),
    confirmPassword: confirmPasswordField().required(),
  }),
};

export const legacyActivationSchema = {
  params: Joi.object({ activationCode: linkToken.required() }),
};

export const sessionIdSchema = (objectId) => ({
  params: Joi.object({ sessionId: objectId().required() }),
});
