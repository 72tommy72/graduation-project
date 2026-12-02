import { Router } from 'express';
import Joi from 'joi';
import { authenticate } from '../../common/middleware/authenticate.js';
import { objectId, validate } from '../../common/middleware/validate.js';
import { scanLimiter } from '../../common/middleware/rate-limit.js';
import { singleImageUpload } from '../../common/middleware/upload.js';
import { paginationSchema } from '../../common/utils/pagination.js';
import { SCAN_RESULTS } from './scan.model.js';
import { AppError, ErrorCodes } from '../../common/errors/AppError.js';
import { hasCurrentConsent } from '../users/disclaimer.js';
import { resolveTimeZone } from './scan.trend.js';
import * as controller from './scans.controller.js';

const router = Router();
const scanIdSchema = { params: Joi.object({ scanId: objectId().required() }) };
const trendSchema = {
  query: Joi.object({
    days: Joi.number().integer().min(7).max(366).default(90),
    bucket: Joi.string().valid('week', 'month').default('week'),
    // IANA time zone, e.g. "Africa/Cairo" (browser: Intl.DateTimeFormat().resolvedOptions().timeZone).
    // Handles daylight saving; returned in its canonical spelling.
    tz: Joi.string()
      .trim()
      .max(64)
      .pattern(/^[A-Za-z0-9_+\-/]+$/)
      .custom((value, helpers) => {
        try {
          return resolveTimeZone(value);
        } catch {
          return helpers.error('any.invalid');
        }
      })
      .messages({
        'any.invalid': 'tz must be an IANA time zone such as Africa/Cairo',
        'string.pattern.base': 'tz must be an IANA time zone such as Africa/Cairo',
      }),
    // Fallback for clients without IANA names: fixed minutes EAST of UTC (180 for UTC+3).
    tzOffset: Joi.number().integer().min(-720).max(840),
  }).oxor('tz', 'tzOffset'),
};

/**
 * Health data is only processed after the user accepted the current disclaimer. Checked before
 * the upload is parsed, so no image is received without consent.
 */
const requireCurrentConsent = (req, res, next) => {
  if (hasCurrentConsent(req.user)) return next();
  return next(
    AppError.forbidden(
      'Please read and accept the disclaimer before scanning (GET /api/v2/users/disclaimer)',
      ErrorCodes.CONSENT_REQUIRED,
    ),
  );
};

const listSchema = {
  query: Joi.object({
    ...paginationSchema,
    result: Joi.string().valid(...Object.values(SCAN_RESULTS)),
  }),
};

router.use(authenticate);

router.post('/', requireCurrentConsent, scanLimiter, ...singleImageUpload('image'), controller.createScan);
router.get('/', validate(listSchema), controller.listScans);
router.get('/summary', controller.getSummary);
router.get('/trend', validate(trendSchema), controller.getTrend);
router.get('/:scanId', validate(scanIdSchema), controller.getScan);
router.delete('/:scanId', validate(scanIdSchema), controller.deleteScan);

export default router;
