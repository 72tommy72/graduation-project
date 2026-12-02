import { Router } from 'express';
import authRoutes from './modules/auth/auth.routes.js';
import usersRoutes from './modules/users/users.routes.js';
import scansRoutes from './modules/scans/scans.routes.js';
import adminRoutes from './modules/admin/admin.routes.js';

/** Versioned API: everything new lives under /api/v2 (the original, unversioned routes are "v1"). */
export const apiV2Router = () => {
  const router = Router();
  router.use('/auth', authRoutes);
  router.use('/users', usersRoutes);
  router.use('/scans', scansRoutes);
  router.use('/admin', adminRoutes);
  return router;
};
