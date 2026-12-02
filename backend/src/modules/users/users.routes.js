import { Router } from 'express';
import { authenticate } from '../../common/middleware/authenticate.js';
import { validate } from '../../common/middleware/validate.js';
import {
  emailActionLimiter,
  emailIpLimiter,
  passwordCheckLimiter,
} from '../../common/middleware/rate-limit.js';
import { singleImageUpload } from '../../common/middleware/upload.js';
import * as controller from './users.controller.js';
import {
  changeEmailSchema,
  changePasswordSchema,
  consentSchema,
  deleteAccountSchema,
  disclaimerQuerySchema,
  patchHealthProfileSchema,
  putHealthProfileSchema,
  updateAccountSchema,
} from './users.validation.js';

const router = Router();

// Public: the list of health categories the app should offer, and the disclaimer text.
router.get('/health-options', controller.getHealthOptions);
router.get('/disclaimer', validate(disclaimerQuerySchema), controller.getDisclaimer);

router.use(authenticate);

router.get('/me', controller.getMe);
router.patch('/me', validate(updateAccountSchema), controller.updateMe);
router.post('/me/consent', validate(consentSchema), controller.acceptDisclaimer);
router.delete('/me', passwordCheckLimiter, validate(deleteAccountSchema), controller.deleteMe);

router.put('/me/health-profile', validate(putHealthProfileSchema), controller.replaceHealthProfile);
router.patch('/me/health-profile', validate(patchHealthProfileSchema), controller.patchHealthProfile);

router.patch('/me/password', passwordCheckLimiter, validate(changePasswordSchema), controller.changePassword);

router.post(
  '/me/email-change',
  passwordCheckLimiter,
  emailIpLimiter,
  emailActionLimiter,
  validate(changeEmailSchema),
  controller.requestEmailChange,
);
router.delete('/me/email-change', controller.cancelEmailChange);

router.put('/me/avatar', ...singleImageUpload('image'), controller.updateAvatar);
router.delete('/me/avatar', controller.removeAvatar);

export default router;
