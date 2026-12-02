import { Router } from 'express';
import Joi from 'joi';
import { authenticate, optionalAuthenticate } from '../../common/middleware/authenticate.js';
import { validate } from '../../common/middleware/validate.js';
import { deprecated } from '../../common/middleware/deprecation.js';
import {
  emailActionLimiter,
  emailIpLimiter,
  loginLimiter,
  passwordCheckLimiter,
  passwordResetLimiter,
  scanLimiter,
} from '../../common/middleware/rate-limit.js';
import { singleImageUpload } from '../../common/middleware/upload.js';
import {
  emailOnlySchema,
  legacyActivationSchema,
  legacyResetPasswordSchema,
  loginSchema,
  legacyRegisterSchema,
  userNameField,
} from '../auth/auth.validation.js';
import {
  changeEmailSchema,
  changePasswordSchema,
  healthFields,
  putHealthProfileSchema,
} from '../users/users.validation.js';
import * as legacy from './legacy.controller.js';

/**
 * Original (v1) paths kept working for the existing mobile client. Disable with
 * ENABLE_LEGACY_ROUTES=false once every client uses /api/v2.
 */
const router = Router();

// ---- /auth ---------------------------------------------------------------
router.post(
  '/auth/register',
  deprecated('/api/v2/auth/register'),
  emailIpLimiter,
  emailActionLimiter,
  validate(legacyRegisterSchema),
  legacy.register,
);
router.get(
  '/auth/confirmEmail/:activationCode',
  deprecated('/api/v2/auth/confirm-email/{token}'),
  validate(legacyActivationSchema),
  legacy.confirmEmail,
);
router.post(
  '/auth/login',
  deprecated('/api/v2/auth/login'),
  loginLimiter,
  validate(loginSchema),
  legacy.login,
);
router.patch(
  '/auth/forgetPassword',
  deprecated('/api/v2/auth/forgot-password'),
  emailIpLimiter,
  emailActionLimiter,
  validate(emailOnlySchema),
  legacy.forgetPassword,
);
router.patch(
  '/auth/resetPassword',
  deprecated('/api/v2/auth/reset-password'),
  passwordResetLimiter,
  validate(legacyResetPasswordSchema),
  legacy.resetPassword,
);
router.get('/auth', deprecated('/api/v2/admin/users'), legacy.removedGetAllUsers);

// ---- /model (anemia detection; anonymous as in v1, persisted when a token is sent) ----
router.post(
  '/model',
  deprecated('/api/v2/scans'),
  optionalAuthenticate({ lenient: true }),
  scanLimiter,
  ...singleImageUpload('image'),
  legacy.detectAnemia,
);

// ---- /userInfo -----------------------------------------------------------
router.post(
  '/userInfo',
  deprecated('/api/v2/users/me/health-profile'),
  authenticate,
  validate(putHealthProfileSchema),
  legacy.submitUserInfo,
);

// ---- /userChanges --------------------------------------------------------
const changes = Router();
changes.use(deprecated('/api/v2/users/me'), authenticate);
changes.patch(
  '/changeName',
  validate({ body: Joi.object({ name: userNameField().required() }) }),
  legacy.changeName,
);
changes.patch('/changePassword', passwordCheckLimiter, validate(changePasswordSchema), legacy.changePassword);
changes.patch(
  '/changeEmail',
  passwordCheckLimiter,
  emailIpLimiter,
  emailActionLimiter,
  validate(changeEmailSchema),
  legacy.changeEmail,
);

const healthFieldRoutes = {
  changeWeight: 'weight',
  changeHeight: 'height',
  changeVegetarian: 'vegetarian',
  changeB12: 'b12',
  changeIllnesses: 'illnesses',
  changePeriod: 'period',
  changeCategory: 'category',
  changeMedications: 'medications',
};
for (const [path, field] of Object.entries(healthFieldRoutes)) {
  const schema = field === 'medications' ? healthFields[field] : healthFields[field].required();
  changes.patch(`/${path}`, validate({ body: Joi.object({ [field]: schema }) }), legacy.changeHealthField);
}

changes.patch(
  '/profileImage',
  ...singleImageUpload(['changeProfileImage', 'image']),
  legacy.changeProfileImage,
);
router.use('/userChanges', changes);

export default router;
