import mongoose from 'mongoose';
import { config } from './env.js';
import { logger } from './logger.js';

// Query-selector injection (e.g. `{ "email": { "$ne": null } }`) is prevented at the edge:
// every controller reads only `req.validated`, where Joi has already coerced each value to a
// scalar of the expected type. `sanitizeFilter` is intentionally NOT enabled globally because
// it would also neutralise the service layer's own trusted operators ($gt, $ne, $in...).
mongoose.set('strictQuery', true);

let connectionPromise = null;

/**
 * Connects once and reuses the same promise. Safe to call from every request in a
 * serverless environment (Vercel) and once at boot in a long-running server.
 */
export const connectDatabase = (uri = config.mongo.uri) => {
  if (mongoose.connection.readyState === 1) return Promise.resolve(mongoose.connection);
  if (!connectionPromise) {
    connectionPromise = mongoose
      .connect(uri, {
        autoIndex: config.mongo.autoIndex,
        serverSelectionTimeoutMS: 10_000,
        maxPoolSize: 10,
      })
      .then(() => {
        logger.info({ db: mongoose.connection.name }, 'Database connection established');
        return mongoose.connection;
      })
      .catch((error) => {
        connectionPromise = null;
        throw error;
      });
  }
  return connectionPromise;
};

export const disconnectDatabase = async () => {
  connectionPromise = null;
  await mongoose.disconnect();
};

/** Used by the readiness probe: true only when the driver can actually reach the server. */
export const pingDatabase = async () => {
  if (mongoose.connection.readyState !== 1) return false;
  try {
    await mongoose.connection.db.admin().command({ ping: 1 });
    return true;
  } catch {
    return false;
  }
};
