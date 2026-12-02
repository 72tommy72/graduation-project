import crypto from 'node:crypto';
import { config } from '../../config/env.js';

// A dedicated key for hashing short one-time codes, derived from the main secret so the
// deployment does not need yet another secret. Rotating JWT_ACCESS_SECRET invalidates
// outstanding reset codes, which is acceptable (they live for minutes).
const codeHashingKey = Buffer.from(
  crypto.hkdfSync('sha256', config.auth.accessSecret, 'anemia-api', 'one-time-codes', 32),
);

/** URL-safe, high-entropy random token (used for activation links and refresh tokens). */
export const randomToken = (bytes = 32) => crypto.randomBytes(bytes).toString('base64url');

/** Plain SHA-256; appropriate for high-entropy random tokens. */
export const sha256 = (value) => crypto.createHash('sha256').update(String(value)).digest('hex');

/**
 * Keyed hash for low-entropy secrets (6-digit codes). A leaked database alone is not enough
 * to recover the codes by enumeration because the key is not stored in the database.
 */
export const hashCode = (value) =>
  crypto.createHmac('sha256', codeHashingKey).update(String(value)).digest('hex');

/** Constant-time comparison of two strings. */
export const safeEqual = (a, b) => {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const bufferA = Buffer.from(a);
  const bufferB = Buffer.from(b);
  return bufferA.length === bufferB.length && crypto.timingSafeEqual(bufferA, bufferB);
};

/** Uniformly distributed numeric code, zero-padded (e.g. "004217"). */
export const numericCode = (digits = 6) =>
  crypto
    .randomInt(0, 10 ** digits)
    .toString()
    .padStart(digits, '0');
