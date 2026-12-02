import Joi from 'joi';
import { HEALTH_CATEGORY_VALUES } from './user.constants.js';
import {
  confirmPasswordField,
  emailField,
  languageField,
  newPasswordField,
  userNameField,
} from '../auth/auth.validation.js';

const shortText = (max) => Joi.string().trim().min(1).max(max);
const optionalText = (max) => Joi.string().trim().max(max).allow('', null);

/**
 * Health-profile fields with real constraints (v1 accepted any string for `category`, which
 * then crashed with a 500 on save, and any number for weight/height).
 * Text fields stay free text, exactly as v1 stored them.
 */
export const healthFields = {
  category: Joi.string().valid(...HEALTH_CATEGORY_VALUES),
  weight: Joi.number().min(0.5).max(500).messages({ 'number.base': 'weight must be a number (kg)' }),
  height: Joi.number().min(20).max(280).messages({ 'number.base': 'height must be a number (cm)' }),
  vegetarian: shortText(100),
  b12: shortText(100),
  illnesses: shortText(1000),
  period: shortText(200),
  medications: optionalText(1000),
};

const requiredHealth = Object.fromEntries(
  Object.entries(healthFields).map(([key, schema]) => [
    key,
    key === 'medications' ? schema : schema.required(),
  ]),
);

/** Full health profile (PUT): every field v1's POST /userInfo required is required here. */
export const putHealthProfileSchema = { body: Joi.object(requiredHealth) };

/** Partial update (PATCH): at least one field. */
export const patchHealthProfileSchema = { body: Joi.object(healthFields).min(1) };

export const updateAccountSchema = {
  body: Joi.object({ userName: userNameField(), language: languageField() }).min(1),
};

export const consentSchema = {
  body: Joi.object({ disclaimerVersion: Joi.string().trim().max(40).required() }),
};

export const disclaimerQuerySchema = {
  query: Joi.object({ lang: languageField() }),
};

export const changePasswordSchema = {
  body: Joi.object({
    currentPassword: Joi.string().min(1).max(128).required(),
    password: newPasswordField().required(),
    confirmPassword: confirmPasswordField().required(),
  }),
};

export const changeEmailSchema = {
  body: Joi.object({
    email: emailField().required(),
    currentPassword: Joi.string().min(1).max(128).required(),
  }),
};

export const deleteAccountSchema = {
  body: Joi.object({ password: Joi.string().min(1).max(128).required() }),
};
