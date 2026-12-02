import mongoose, { Schema } from 'mongoose';

export const REVOKE_REASONS = Object.freeze({
  LOGOUT: 'logout',
  LOGOUT_ALL: 'logout_all',
  PASSWORD_CHANGED: 'password_changed',
  PASSWORD_RESET: 'password_reset',
  EMAIL_CHANGED: 'email_changed',
  REFRESH_REUSE: 'refresh_token_reuse',
  ACCOUNT_DELETED: 'account_deleted',
});

/**
 * One document per logged-in device. Replaces v1's `tokens` collection, which stored raw,
 * never-expiring JWTs. Refresh tokens are not stored at all: they are signatures over
 * (session id, generation, per-session salt) and are recomputed on use.
 */
const sessionSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    salt: { type: String, required: true, select: false },
    // Incremented on every refresh; only the token of the current generation is valid.
    generation: { type: Number, required: true, default: 0 },
    rotatedAt: { type: Date },
    userAgent: { type: String, maxlength: 512 },
    ip: { type: String, maxlength: 64 },
    lastUsedAt: { type: Date, default: Date.now },
    // TTL: MongoDB deletes the session document once it expires.
    expiresAt: { type: Date, required: true, index: { expires: 0 } },
    revokedAt: { type: Date },
    revokedReason: { type: String, enum: Object.values(REVOKE_REASONS) },
  },
  { timestamps: true },
);

sessionSchema.methods.isActive = function isActive(now = new Date()) {
  return !this.revokedAt && this.expiresAt > now;
};

export const Session = mongoose.models.Session ?? mongoose.model('Session', sessionSchema);
