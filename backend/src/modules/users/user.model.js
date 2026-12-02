import mongoose, { Schema } from 'mongoose';
import { DEFAULT_LANGUAGE, HEALTH_CATEGORY_VALUES, LANGUAGES, ROLES } from './user.constants.js';

const userSchema = new Schema(
  {
    userName: { type: String, required: true, trim: true, minlength: 3, maxlength: 30 },
    email: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      maxlength: 254,
      unique: true,
    },
    password: { type: String, required: true, select: false },
    role: { type: String, enum: Object.values(ROLES), default: ROLES.USER },
    language: { type: String, enum: LANGUAGES, default: DEFAULT_LANGUAGE },

    // Which version of the medical disclaimer the user accepted, and when (health-data consent).
    consent: {
      disclaimerVersion: { type: String },
      disclaimerAcceptedAt: { type: Date },
    },

    isConfirmed: { type: Boolean, default: false },
    activationTokenHash: { type: String, select: false, index: { sparse: true } },
    activationExpiresAt: { type: Date, select: false },

    passwordReset: {
      type: new Schema(
        {
          codeHash: { type: String, required: true },
          expiresAt: { type: Date, required: true },
          attempts: { type: Number, default: 0 },
        },
        { _id: false },
      ),
      select: false,
      default: undefined,
    },
    // Rolling one-hour window of issued reset codes (per-account cap).
    resetRequests: {
      type: new Schema({ windowStart: Date, count: Number }, { _id: false }),
      select: false,
      default: undefined,
    },
    passwordChangedAt: { type: Date },

    pendingEmail: { type: String, trim: true, lowercase: true, maxlength: 254 },
    emailChangeTokenHash: { type: String, select: false, index: { sparse: true } },
    emailChangeExpiresAt: { type: Date, select: false },

    profileImage: {
      url: { type: String, default: null },
      id: { type: String, default: null },
    },

    // Health profile — kept top-level (as in v1) so existing documents need no migration.
    category: { type: String, enum: HEALTH_CATEGORY_VALUES },
    weight: { type: Number, min: 0.5, max: 500 },
    height: { type: Number, min: 20, max: 280 },
    vegetarian: { type: String, trim: true, maxlength: 100 },
    b12: { type: String, trim: true, maxlength: 100 },
    illnesses: { type: String, trim: true, maxlength: 1000 },
    medications: { type: String, trim: true, maxlength: 1000 },
    period: { type: String, trim: true, maxlength: 200 },

    lastLoginAt: { type: Date },
  },
  { timestamps: true },
);

export const User = mongoose.models.User ?? mongoose.model('User', userSchema);
