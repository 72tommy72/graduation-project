/**
 * Vercel serverless entry point. Vercel's Node runtime accepts an Express app as the default
 * export (v1 imported `serverless-http`, which was never installed, so this file crashed on
 * import). The database connection is opened lazily and reused across invocations.
 */
import { createApp } from '../src/app.js';

export default createApp({ connectOnRequest: true });
