import { Router } from 'express';
import { authenticate, optionalAuthenticate } from '../../common/middleware/authenticate.js';
import { requireTrustedOrigin } from '../../common/middleware/origin.js';
import { objectId, validate } from '../../common/middleware/validate.js';
import {
  emailActionLimiter,
  emailIpLimiter,
  loginLimiter,
  passwordResetLimiter,
  refreshLimiter,
} from '../../common/middleware/rate-limit.js';
import * as controller from './auth.controller.js';
import {
  emailOnlySchema,
  linkTokenBodySchema,
  linkTokenSchema,
  loginSchema,
  refreshSchema,
  registerSchema,
  resetPasswordSchema,
  sessionIdSchema,
} from './auth.validation.js';

const router = Router();

router.post('/register', emailIpLimiter, emailActionLimiter, validate(registerSchema), controller.register);
router.get('/confirm-email/:token', validate(linkTokenSchema), controller.confirmEmail);
router.post('/confirm-email', validate(linkTokenBodySchema), controller.confirmEmailFromApp);
router.post(
  '/resend-activation',
  emailIpLimiter,
  emailActionLimiter,
  validate(emailOnlySchema),
  controller.resendActivation,
);

router.post('/login', loginLimiter, validate(loginSchema), controller.login);
router.post('/refresh', refreshLimiter, requireTrustedOrigin, validate(refreshSchema), controller.refresh);
router.post(
  '/logout',
  requireTrustedOrigin,
  optionalAuthenticate({ lenient: true }),
  validate(refreshSchema),
  controller.logout,
);
router.post('/logout-all', authenticate, controller.logoutAll);

router.get('/sessions', authenticate, controller.listSessions);
router.delete(
  '/sessions/:sessionId',
  authenticate,
  validate(sessionIdSchema(objectId)),
  controller.revokeSession,
);

router.post(
  '/forgot-password',
  emailIpLimiter,
  emailActionLimiter,
  validate(emailOnlySchema),
  controller.forgotPassword,
);
router.post('/reset-password', passwordResetLimiter, validate(resetPasswordSchema), controller.resetPassword);

router.get('/confirm-email-change/:token', validate(linkTokenSchema), controller.confirmEmailChange);
router.post('/confirm-email-change', validate(linkTokenBodySchema), controller.confirmEmailChangeFromApp);

export default router;
