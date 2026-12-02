import { Router } from 'express';
import { createRequire } from 'node:module';
import { pingDatabase } from '../../config/database.js';

const require = createRequire(import.meta.url);
const { version } = require('../../../package.json');

const router = Router();

/** Liveness: the process is up. Never touches dependencies. */
router.get('/health', (req, res) => {
  res.json({ status: 'ok', version, uptimeSeconds: Math.round(process.uptime()) });
});

/** Readiness: the instance can serve traffic (database reachable). */
router.get('/ready', async (req, res) => {
  const database = await pingDatabase();
  res.status(database ? 200 : 503).json({
    status: database ? 'ready' : 'not_ready',
    checks: { database: database ? 'up' : 'down' },
  });
});

export default router;
