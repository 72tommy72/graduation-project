export const ROLES = Object.freeze({ USER: 'user', ADMIN: 'admin' });

/** Languages for emails and server-rendered pages. The app translates API messages itself. */
export const LANGUAGES = Object.freeze(['en', 'ar']);
export const DEFAULT_LANGUAGE = 'en';

/**
 * Health categories used by the anemia model's reference ranges. The values are kept exactly
 * as v1 stored them so existing data and clients stay valid; `label` is for display only.
 */
export const HEALTH_CATEGORIES = Object.freeze([
  { value: 'Infants', label: 'Infant' },
  { value: 'Young children', label: 'Young child' },
  { value: 'Adult males', label: 'Adult male' },
  { value: 'Adult female not p', label: 'Adult female (not pregnant)' },
  { value: 'Adult female p', label: 'Adult female (pregnant)' },
]);

export const HEALTH_CATEGORY_VALUES = Object.freeze(HEALTH_CATEGORIES.map((c) => c.value));

/** Fields that make up the health profile (stored top-level on the user, as in v1). */
export const HEALTH_FIELDS = Object.freeze([
  'category',
  'weight',
  'height',
  'vegetarian',
  'b12',
  'illnesses',
  'medications',
  'period',
]);

/** Fields v1's POST /userInfo required; the profile counts as complete when all are set. */
export const REQUIRED_HEALTH_FIELDS = Object.freeze([
  'category',
  'weight',
  'height',
  'vegetarian',
  'b12',
  'illnesses',
  'period',
]);

/** `$unset` spec that cancels an email change in progress. */
export const PENDING_EMAIL_CHANGE_FIELDS = Object.freeze({
  pendingEmail: 1,
  emailChangeTokenHash: 1,
  emailChangeExpiresAt: 1,
});

/** Public id of the shared default avatar that v1 wrongly used as every user's upload target. */
export const LEGACY_DEFAULT_AVATAR_ID = 'l60Hf_flogsg';

/**
 * v1's default avatar URL, returned to the legacy app when a user has no photo (the v1 app
 * expects a URL). See the operator checklist in docs/AUDIT.md about restoring this asset.
 */
export const LEGACY_DEFAULT_AVATAR_URL =
  'https://res.cloudinary.com/dulsrsc7l/image/upload/v1708529706/l60Hf_flogsg.png';
