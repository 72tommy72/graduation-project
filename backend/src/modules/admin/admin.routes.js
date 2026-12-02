import { Router } from 'express';
import Joi from 'joi';
import { authenticate, authorize } from '../../common/middleware/authenticate.js';
import { objectId, validate } from '../../common/middleware/validate.js';
import { paginationSchema } from '../../common/utils/pagination.js';
import { ROLES } from '../users/user.constants.js';
import * as controller from './admin.controller.js';

const router = Router();

const listUsersSchema = {
  query: Joi.object({
    ...paginationSchema,
    search: Joi.string().trim().max(100),
    confirmed: Joi.boolean(),
    role: Joi.string().valid(...Object.values(ROLES)),
  }),
};
const userIdSchema = { params: Joi.object({ userId: objectId().required() }) };

// Admins are created only with `npm run admin:grant` — there is no API to change roles,
// so there is no API-level path to privilege escalation.
router.use(authenticate, authorize(ROLES.ADMIN));

router.get('/users', validate(listUsersSchema), controller.listUsers);
router.get('/users/:userId', validate(userIdSchema), controller.getUser);
router.get('/stats', controller.getStats);

export default router;
