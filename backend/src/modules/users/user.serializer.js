import {
  HEALTH_FIELDS,
  LEGACY_DEFAULT_AVATAR_ID,
  LEGACY_DEFAULT_AVATAR_URL,
  REQUIRED_HEALTH_FIELDS,
} from './user.constants.js';
import { hasCurrentConsent } from './disclaimer.js';

const isSet = (value) => value !== undefined && value !== null && value !== '';

/**
 * The only shape in which a user leaves the API. Password hashes, activation/reset/email
 * tokens and internal flags never appear here, whatever the query selected.
 */
export const toPublicUser = (user) => {
  if (!user) return null;
  const healthProfile = Object.fromEntries(HEALTH_FIELDS.map((field) => [field, user[field] ?? null]));

  return {
    id: String(user._id),
    userName: user.userName,
    email: user.email,
    pendingEmail: user.pendingEmail ?? null,
    role: user.role ?? 'user',
    language: user.language ?? 'en',
    isConfirmed: Boolean(user.isConfirmed),
    avatarUrl: user.profileImage?.url ?? null,
    consent: {
      disclaimerAccepted: hasCurrentConsent(user),
      disclaimerVersion: user.consent?.disclaimerVersion ?? null,
      disclaimerAcceptedAt: user.consent?.disclaimerAcceptedAt ?? null,
    },
    healthProfile,
    healthProfileComplete: REQUIRED_HEALTH_FIELDS.every((field) => isSet(user[field])),
    lastLoginAt: user.lastLoginAt ?? null,
    createdAt: user.createdAt ?? null,
    updatedAt: user.updatedAt ?? null,
  };
};

/**
 * The user document shape the v1 mobile app was built against (`_id`, top-level health
 * fields, `profileImage.url`) — minus every secret. Used only by the legacy routes.
 */
export const toLegacyUser = (user) => {
  if (!user) return null;
  const legacy = {
    _id: String(user._id),
    userName: user.userName,
    email: user.email,
    isConfirmed: Boolean(user.isConfirmed),
    role: user.role ?? 'user',
    profileImage: {
      url: user.profileImage?.url ?? LEGACY_DEFAULT_AVATAR_URL,
      id: user.profileImage?.id ?? LEGACY_DEFAULT_AVATAR_ID,
    },
  };
  for (const field of HEALTH_FIELDS) {
    if (user[field] !== undefined && user[field] !== null) legacy[field] = user[field];
  }
  if (user.createdAt) legacy.createdAt = user.createdAt;
  if (user.updatedAt) legacy.updatedAt = user.updatedAt;
  return legacy;
};

/** Compact variant for admin lists. */
export const toAdminListUser = (user) => {
  const full = toPublicUser(user);
  return {
    id: full.id,
    userName: full.userName,
    email: full.email,
    role: full.role,
    isConfirmed: full.isConfirmed,
    healthProfileComplete: full.healthProfileComplete,
    lastLoginAt: full.lastLoginAt,
    createdAt: full.createdAt,
  };
};
