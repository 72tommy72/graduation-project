import { isArabic, t } from '../i18n/index.jsx';

const FIELD_NAMES = { userName: 'Name', email: 'Email', password: 'Password', confirmPassword: 'Confirm password', weight: 'Weight', height: 'Height', code: 'Code', currentPassword: 'Current password' };

/** The server's validation messages are English; these patterns translate them. */
const VALIDATION_PATTERNS = [
  [/ is not allowed to be empty$| is required$/, '{field}: this field is required'],
  [/length must be at least (\d+) characters long$|must be at least (\d+) characters long$/, '{field}: use at least {n} characters'],
  [/length must be less than or equal to (\d+) characters long$/, '{field}: use at most {n} characters'],
  [/must be a valid email$/, 'Enter a valid email address'],
  [/must contain at least one letter$/, 'The password needs at least one letter'],
  [/must contain at least one number$/, 'The password needs at least one number'],
  [/^passwords do not match$/, 'Passwords do not match'],
  [/may only contain letters, numbers/, 'The name may only contain letters, numbers, spaces and . _ -'],
  [/^code must be 6 digits$/, 'The code must be 6 digits'],
  [/must be greater than or equal to ([\d.]+)$/, '{field}: the smallest value is {n}'],
  [/must be less than or equal to ([\d.]+)$/, '{field}: the largest value is {n}'],
  [/must be a number/, '{field}: enter a number'],
];

function arabicDetail({ field, message }) {
  const key = String(field ?? '').split('.').pop();
  const name = t(FIELD_NAMES[key] ?? key);
  for (const [pattern, text] of VALIDATION_PATTERNS) {
    const match = String(message).match(pattern);
    if (match) return t(text, { field: name, n: match[1] ?? match[2] ?? '' });
  }
  return t('{field}: check this value', { field: name });
}

const MESSAGES = {
  NETWORK_ERROR: 'Cannot reach the server. Check your connection and try again.',
  API_UNREACHABLE: 'The server is not running. Start the API and try again.',
  INVALID_CREDENTIALS: 'Invalid email or password.',
  ACCOUNT_NOT_CONFIRMED: 'Please confirm your email before logging in.',
  EMAIL_IN_USE: 'This email is already in use.',
  SAME_EMAIL: 'This is already your email address.',
  WRONG_PASSWORD: 'Current password is incorrect.',
  INVALID_OR_EXPIRED_CODE: 'The code is invalid or has expired.',
  INVALID_OR_EXPIRED_LINK: 'This link is invalid or has expired.',
  EMAIL_DELIVERY_FAILED: 'We could not send the email. Try again later.',
  DISCLAIMER_OUTDATED: 'The disclaimer has changed. Please read it again.',
  CONSENT_REQUIRED: 'Please accept the medical disclaimer first.',
  NOT_AN_EYE_IMAGE: 'The photo does not look like the inner lower eyelid.',
  INVALID_IMAGE: 'Use a valid JPEG or PNG image.',
  FILE_TOO_LARGE: 'The image is too large (5 MB maximum).',
  FEATURE_NOT_CONFIGURED: 'This feature is not set up on the server yet.',
  UPSTREAM_ERROR: 'The analysis service failed. Try again in a moment.',
  UPSTREAM_TIMEOUT: 'The analysis took too long. Try again.',
  UPSTREAM_BUSY: 'The analysis service is busy. Try again in a moment.',
  SERVER_BUSY: 'The server is busy. Try again in a moment.',
  RATE_LIMITED: 'Too many attempts. Wait a few minutes and try again.',
  IMAGE_REQUIRED: 'Choose a photo first.',
  NOT_FOUND: 'This item was not found.',
  FORBIDDEN: 'You are not allowed to do this.',
  INTERNAL_ERROR: 'Something went wrong. Please try again later.',
};

export function errorText(err) {
  if (err?.code === 'VALIDATION_ERROR' && err.details?.length) {
    if (isArabic()) return err.details.map(arabicDetail).join('. ');
    return err.details
      .map((d) => {
        const field = String(d.field ?? '').split('.').pop();
        return String(d.message).replace(/"?(body\.)?(\w+)"?/, (m, _b, w) => (w === field ? (FIELD_NAMES[w] ?? w) : m));
      })
      .join('. ');
  }
  const known = MESSAGES[err?.code];
  if (known) return t(known);
  // Other server messages are English only.
  if (isArabic()) return t('Something went wrong.');
  return err?.message ?? 'Something went wrong.';
}

