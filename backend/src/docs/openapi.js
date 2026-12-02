import { createRequire } from 'node:module';
import { config } from '../config/env.js';
import { HEALTH_CATEGORY_VALUES } from '../modules/users/user.constants.js';

const require = createRequire(import.meta.url);
const { version } = require('../../package.json');

// ---------- helpers ----------------------------------------------------------
const ref = (name) => ({ $ref: `#/components/schemas/${name}` });
const jsonBody = (schema, required = true) => ({ required, content: { 'application/json': { schema } } });
const imageBody = (field) => ({
  required: true,
  content: {
    'multipart/form-data': {
      schema: {
        type: 'object',
        required: [field],
        properties: { [field]: { type: 'string', format: 'binary', description: 'JPEG or PNG image' } },
      },
    },
  },
});
const success = (description, dataSchema, extra = {}) => ({
  description,
  content: {
    'application/json': {
      schema: {
        type: 'object',
        properties: {
          success: { type: 'boolean', example: true },
          message: { type: 'string' },
          data: dataSchema ?? { nullable: true },
          ...extra,
        },
      },
    },
  },
});
const error = (description) => ({ description, content: { 'application/json': { schema: ref('Error') } } });
const E = {
  400: error('Validation error / bad request'),
  401: error('Missing, invalid or expired access token'),
  403: error('Forbidden'),
  404: error('Not found'),
  409: error('Conflict'),
  413: error('File too large'),
  422: error('Unprocessable (e.g. not an eye image)'),
  429: error('Too many requests'),
  502: error('Upstream service error'),
  503: error('Feature not configured / service unavailable'),
  504: error('Upstream service timeout'),
};
const pick = (...codes) => Object.fromEntries(codes.map((c) => [c, E[c]]));
const secured = [{ bearerAuth: [] }];
const pathParam = (name, description) => ({
  name,
  in: 'path',
  required: true,
  schema: { type: 'string' },
  description,
});
const queryParam = (name, schema, description) => ({
  name,
  in: 'query',
  required: false,
  schema,
  description,
});
const userData = { type: 'object', properties: { user: ref('User') } };

// ---------- schemas ----------------------------------------------------------
const schemas = {
  Error: {
    type: 'object',
    properties: {
      success: { type: 'boolean', example: false },
      message: { type: 'string', example: 'Validation failed' },
      error: {
        type: 'object',
        properties: {
          code: { type: 'string', example: 'VALIDATION_ERROR' },
          details: {
            type: 'array',
            items: { type: 'object', properties: { field: { type: 'string' }, message: { type: 'string' } } },
          },
        },
      },
      requestId: { type: 'string', example: '3f1c2a9e-7b1d-4c8e-9a51-0f7f6c1d2e3b' },
    },
  },
  HealthProfile: {
    type: 'object',
    properties: {
      category: { type: 'string', enum: HEALTH_CATEGORY_VALUES, nullable: true },
      weight: { type: 'number', description: 'kg', example: 70, nullable: true },
      height: { type: 'number', description: 'cm', example: 175, nullable: true },
      vegetarian: { type: 'string', example: 'no', nullable: true },
      b12: { type: 'string', example: 'normal', nullable: true },
      illnesses: { type: 'string', example: 'none', nullable: true },
      medications: { type: 'string', example: 'iron supplements', nullable: true },
      period: { type: 'string', example: 'regular', nullable: true },
    },
  },
  User: {
    type: 'object',
    properties: {
      id: { type: 'string', example: '66f2a1c4e4b0a1b2c3d4e5f6' },
      userName: { type: 'string', example: 'Mohamed Hatem' },
      email: { type: 'string', format: 'email' },
      pendingEmail: { type: 'string', format: 'email', nullable: true },
      role: { type: 'string', enum: ['user', 'admin'] },
      isConfirmed: { type: 'boolean' },
      avatarUrl: { type: 'string', format: 'uri', nullable: true },
      language: {
        type: 'string',
        enum: ['en', 'ar'],
        description: 'Language of emails (and a hint for the web app UI)',
      },
      consent: {
        type: 'object',
        properties: {
          disclaimerAccepted: {
            type: 'boolean',
            description:
              'false → show the disclaimer (GET /users/disclaimer) and POST /users/me/consent before the first scan',
          },
          disclaimerVersion: { type: 'string', nullable: true, example: '2026-09-25' },
          disclaimerAcceptedAt: { type: 'string', format: 'date-time', nullable: true },
        },
      },
      healthProfile: ref('HealthProfile'),
      healthProfileComplete: { type: 'boolean' },
      lastLoginAt: { type: 'string', format: 'date-time', nullable: true },
      createdAt: { type: 'string', format: 'date-time', nullable: true },
      updatedAt: { type: 'string', format: 'date-time', nullable: true },
    },
  },
  Tokens: {
    type: 'object',
    properties: {
      tokenType: { type: 'string', example: 'Bearer' },
      accessToken: { type: 'string' },
      expiresIn: { type: 'integer', description: 'Access token lifetime in seconds', example: 900 },
      refreshToken: {
        type: 'string',
        description:
          'Only when REFRESH_TOKEN_TRANSPORT is body/both (native apps). Web apps get an httpOnly cookie instead.',
      },
      refreshTokenExpiresAt: { type: 'string', format: 'date-time' },
    },
  },
  Scan: {
    type: 'object',
    properties: {
      id: { type: 'string' },
      result: { type: 'string', enum: ['anemia', 'non_anemia', 'inconclusive'] },
      isAnemic: { type: 'boolean', nullable: true },
      confidence: { type: 'number', minimum: 0, maximum: 1, nullable: true },
      classConfidences: {
        type: 'object',
        properties: {
          anemia: { type: 'number', nullable: true },
          nonAnemia: { type: 'number', nullable: true },
        },
      },
      eyeDetectionConfidence: { type: 'number', nullable: true },
      simulated: {
        type: 'boolean',
        description: 'true when produced by the development mock or demo seed — show a "demo result" badge',
      },
      message: { type: 'string', example: 'No signs of anemia detected' },
      createdAt: { type: 'string', format: 'date-time' },
    },
  },
  Disclaimer: {
    type: 'object',
    properties: {
      version: { type: 'string', example: '2026-09-25' },
      language: { type: 'string', enum: ['en', 'ar'] },
      text: { type: 'string' },
    },
  },
  TrendPoint: {
    type: 'object',
    properties: {
      start: {
        type: 'string',
        format: 'date-time',
        description: 'Bucket start (user local midnight, in UTC)',
      },
      end: { type: 'string', format: 'date-time', description: 'Exclusive bucket end' },
      total: { type: 'integer' },
      anemia: { type: 'integer' },
      nonAnemia: { type: 'integer' },
      inconclusive: { type: 'integer' },
      averageAnemiaConfidence: {
        type: 'number',
        nullable: true,
        description: 'Mean model probability of "anemia" in the bucket; null when the bucket is empty',
      },
    },
  },
  Trend: {
    type: 'object',
    properties: {
      bucket: { type: 'string', enum: ['week', 'month'] },
      days: { type: 'integer' },
      timeZone: {
        type: 'string',
        example: 'Africa/Cairo',
        description: 'Canonical IANA name, a fixed offset such as "+03:00", or "UTC"',
      },
      from: {
        type: 'string',
        format: 'date-time',
        description: 'Start of the first bucket: the week/month containing now − days (window rounded down)',
      },
      to: { type: 'string', format: 'date-time' },
      totals: {
        type: 'object',
        properties: {
          total: { type: 'integer' },
          anemia: { type: 'integer' },
          nonAnemia: { type: 'integer' },
          inconclusive: { type: 'integer' },
        },
      },
      points: {
        type: 'array',
        description: 'Consecutive buckets, oldest first; empty buckets are included',
        items: ref('TrendPoint'),
      },
    },
  },
  PageMeta: {
    type: 'object',
    properties: {
      page: { type: 'integer' },
      limit: { type: 'integer' },
      total: { type: 'integer' },
      totalPages: { type: 'integer' },
      hasNextPage: { type: 'boolean' },
    },
  },
  Session: {
    type: 'object',
    properties: {
      id: { type: 'string' },
      userAgent: { type: 'string', nullable: true },
      ip: { type: 'string', nullable: true },
      createdAt: { type: 'string', format: 'date-time' },
      lastUsedAt: { type: 'string', format: 'date-time' },
      expiresAt: { type: 'string', format: 'date-time' },
      current: { type: 'boolean' },
    },
  },
};

const passwordRules = {
  type: 'string',
  minLength: 8,
  maxLength: 72,
  description: 'At least 8 characters with a letter and a number',
};
const email = { type: 'string', format: 'email' };

// ---------- paths --------------------------------------------------------------
const v1 = {
  '/api/v2/auth/register': {
    post: {
      tags: ['Auth'],
      summary: 'Create an account (sends a confirmation email)',
      description:
        'Registering again with the email of an unconfirmed account only sends a fresh link (200), in the language of this request; the existing account (password, language, consent) is not changed.',
      requestBody: jsonBody({
        type: 'object',
        required: ['userName', 'email', 'password', 'confirmPassword', 'acceptedDisclaimer'],
        properties: {
          userName: { type: 'string', minLength: 3, maxLength: 30 },
          email,
          password: passwordRules,
          confirmPassword: { type: 'string' },
          acceptedDisclaimer: {
            type: 'boolean',
            enum: [true],
            description:
              'The user ticked "I have read the disclaimer" (GET /users/disclaimer). Recorded with its version.',
          },
          disclaimerVersion: {
            type: 'string',
            example: '2026-09-25',
            description:
              'Version of the disclaimer text you displayed. Recommended: when it is not the current one, the request fails with 409 DISCLAIMER_OUTDATED and no account is created.',
          },
          language: {
            type: 'string',
            enum: ['en', 'ar'],
            description: 'Email language. Defaults to the Accept-Language header, then English.',
          },
        },
      }),
      responses: {
        201: success('Account created', {
          type: 'object',
          properties: { user: ref('User'), activationEmailSent: { type: 'boolean' } },
        }),
        200: success('Unconfirmed account: a fresh link was sent'),
        ...pick(400, 429),
        409: error(
          'Email already registered (EMAIL_IN_USE) or outdated disclaimer version (DISCLAIMER_OUTDATED)',
        ),
      },
    },
  },
  '/api/v2/auth/confirm-email/{token}': {
    get: {
      tags: ['Auth'],
      summary: 'Confirm the account email (API-hosted link)',
      description:
        'Used when FRONTEND_URL is not set: the email links here directly. Returns an HTML page to browsers and JSON to API clients.',
      parameters: [pathParam('token', 'Token from the confirmation link')],
      responses: { 200: success('Email confirmed', userData), ...pick(400) },
    },
  },
  '/api/v2/auth/confirm-email': {
    post: {
      tags: ['Auth'],
      summary: 'Confirm the account email (web app)',
      description:
        'With FRONTEND_URL set, the email opens `{FRONTEND_URL}/confirm-email#token=...`; that page reads the fragment and POSTs the token here.',
      requestBody: jsonBody({
        type: 'object',
        required: ['token'],
        properties: { token: { type: 'string' } },
      }),
      responses: {
        200: success('Email confirmed', userData),
        400: error('INVALID_OR_EXPIRED_LINK / validation'),
      },
    },
  },
  '/api/v2/auth/resend-activation': {
    post: {
      tags: ['Auth'],
      summary: 'Resend the confirmation email',
      description: 'Always returns the same response, whether or not the email is registered.',
      requestBody: jsonBody({ type: 'object', required: ['email'], properties: { email } }),
      responses: { 200: success('Request accepted'), ...pick(400, 429) },
    },
  },
  '/api/v2/auth/login': {
    post: {
      tags: ['Auth'],
      summary: 'Log in: access token in the body, refresh token in an httpOnly cookie',
      description:
        'Web (REFRESH_TOKEN_TRANSPORT=cookie, default): the refresh token is set as an httpOnly cookie (`refresh_token`; `__Host-refresh_token` over HTTPS) and is NOT in the body. Call with `credentials: "include"`. With `both`, requests without an Origin header (native apps) get it as `tokens.refreshToken` instead.',
      requestBody: jsonBody({
        type: 'object',
        required: ['email', 'password'],
        properties: { email, password: { type: 'string' } },
      }),
      responses: {
        200: success('Logged in', {
          type: 'object',
          properties: { user: ref('User'), tokens: ref('Tokens') },
        }),
        401: error('Invalid email or password'),
        403: error('Email not confirmed yet (ACCOUNT_NOT_CONFIRMED)'),
        ...pick(400, 429),
      },
    },
  },
  '/api/v2/auth/refresh': {
    post: {
      tags: ['Auth'],
      summary: 'Get a new access token (rotates the refresh token)',
      description:
        'Web: send no body, just the cookie (`credentials: "include"`); a new cookie is set. Native apps (REFRESH_TOKEN_TRANSPORT both/body): send `refreshToken` in the body. The token is single-use and opaque: parallel uses within a few seconds all get the same new tokens, a later replay of an older token revokes the session (REFRESH_TOKEN_REUSED). Browser requests from origins that are not trusted get 403 ORIGIN_NOT_ALLOWED.',
      security: [{ refreshCookie: [] }, {}],
      requestBody: jsonBody(
        {
          type: 'object',
          properties: { refreshToken: { type: 'string', description: 'Native apps only' } },
        },
        false,
      ),
      responses: {
        200: success('New tokens', {
          type: 'object',
          properties: { user: ref('User'), tokens: ref('Tokens') },
        }),
        ...pick(400, 401, 429),
      },
    },
  },
  '/api/v2/auth/logout': {
    post: {
      tags: ['Auth'],
      summary: 'End the current session',
      description:
        'Works with the access token, or with only the refresh cookie when the access token has expired. Always 200; clears the cookie.',
      security: [{ bearerAuth: [] }, { refreshCookie: [] }, {}],
      responses: { 200: success('Logged out'), 403: error('ORIGIN_NOT_ALLOWED') },
    },
  },
  '/api/v2/auth/logout-all': {
    post: {
      tags: ['Auth'],
      summary: 'End every session of the user (all devices)',
      security: secured,
      responses: {
        200: success('Logged out everywhere', {
          type: 'object',
          properties: { revokedSessions: { type: 'integer' } },
        }),
        ...pick(401),
      },
    },
  },
  '/api/v2/auth/sessions': {
    get: {
      tags: ['Auth'],
      summary: 'List active sessions (devices)',
      security: secured,
      responses: {
        200: success('Sessions', {
          type: 'object',
          properties: { sessions: { type: 'array', items: ref('Session') } },
        }),
        ...pick(401),
      },
    },
  },
  '/api/v2/auth/sessions/{sessionId}': {
    delete: {
      tags: ['Auth'],
      summary: 'Sign out one device',
      security: secured,
      parameters: [pathParam('sessionId', 'Session id')],
      responses: { 200: success('Session revoked'), ...pick(400, 401, 404) },
    },
  },
  '/api/v2/auth/forgot-password': {
    post: {
      tags: ['Auth'],
      summary: 'Email a 6-digit password reset code',
      description:
        'Always returns the same response. The code expires after 10 minutes and allows 5 attempts.',
      requestBody: jsonBody({ type: 'object', required: ['email'], properties: { email } }),
      responses: { 200: success('Request accepted'), ...pick(400, 429) },
    },
  },
  '/api/v2/auth/reset-password': {
    post: {
      tags: ['Auth'],
      summary: 'Set a new password with the emailed code',
      description: 'Signs out every device and cancels any pending email change.',
      requestBody: jsonBody({
        type: 'object',
        required: ['email', 'code', 'password', 'confirmPassword'],
        properties: {
          email,
          code: { type: 'string', pattern: '^\\d{6}$', example: '482913' },
          password: passwordRules,
          confirmPassword: { type: 'string' },
        },
      }),
      responses: {
        200: success('Password updated'),
        400: error('Invalid or expired code (INVALID_OR_EXPIRED_CODE) / validation'),
        ...pick(429),
      },
    },
  },
  '/api/v2/auth/confirm-email-change/{token}': {
    get: {
      tags: ['Auth'],
      summary: 'Confirm a new email address (API-hosted link); signs out every device',
      parameters: [pathParam('token', 'Token from the confirmation link')],
      responses: { 200: success('Email changed', userData), ...pick(400, 409) },
    },
  },
  '/api/v2/auth/confirm-email-change': {
    post: {
      tags: ['Auth'],
      summary: 'Confirm a new email address (web app); signs out every device',
      description:
        'The email opens `{FRONTEND_URL}/confirm-email-change#token=...`; that page reads the fragment and POSTs the token here.',
      requestBody: jsonBody({
        type: 'object',
        required: ['token'],
        properties: { token: { type: 'string' } },
      }),
      responses: { 200: success('Email changed', userData), ...pick(400, 409) },
    },
  },

  '/api/v2/users/health-options': {
    get: {
      tags: ['Users'],
      summary: 'Health categories the app should offer',
      responses: {
        200: success('Categories', {
          type: 'object',
          properties: {
            categories: {
              type: 'array',
              items: { type: 'object', properties: { value: { type: 'string' }, label: { type: 'string' } } },
            },
          },
        }),
      },
    },
  },
  '/api/v2/users/disclaimer': {
    get: {
      tags: ['Users'],
      summary: 'Current medical disclaimer text and version (public)',
      description: 'Show it on the sign-up page and in the consent dialog before the first scan.',
      parameters: [
        queryParam(
          'lang',
          { type: 'string', enum: ['en', 'ar'] },
          'Overrides the Accept-Language header (default English)',
        ),
      ],
      responses: { 200: success('Disclaimer', ref('Disclaimer')), ...pick(400) },
    },
  },
  '/api/v2/users/me/consent': {
    post: {
      tags: ['Users'],
      summary: 'Accept the current disclaimer',
      description:
        'Needed once per disclaimer version by accounts without consent (e.g. created by the old app) before POST /scans.',
      security: secured,
      requestBody: jsonBody({
        type: 'object',
        required: ['disclaimerVersion'],
        properties: { disclaimerVersion: { type: 'string', example: '2026-09-25' } },
      }),
      responses: {
        200: success('Accepted', userData),
        ...pick(400, 401),
        409: error('The version shown is no longer current (DISCLAIMER_OUTDATED): fetch it again'),
      },
    },
  },
  '/api/v2/users/me': {
    get: {
      tags: ['Users'],
      summary: 'Current user profile',
      security: secured,
      responses: { 200: success('Profile', userData), ...pick(401) },
    },
    patch: {
      tags: ['Users'],
      summary: 'Update account details (name and/or email language)',
      security: secured,
      requestBody: jsonBody({
        type: 'object',
        minProperties: 1,
        properties: {
          userName: { type: 'string', minLength: 3, maxLength: 30 },
          language: { type: 'string', enum: ['en', 'ar'] },
        },
      }),
      responses: { 200: success('Updated', userData), ...pick(400, 401) },
    },
    delete: {
      tags: ['Users'],
      summary: 'Delete the account and all its data',
      security: secured,
      requestBody: jsonBody({
        type: 'object',
        required: ['password'],
        properties: { password: { type: 'string' } },
      }),
      responses: {
        200: success('Deleted'),
        400: error('Wrong password (WRONG_PASSWORD) / validation'),
        ...pick(401),
      },
    },
  },
  '/api/v2/users/me/health-profile': {
    put: {
      tags: ['Users'],
      summary: 'Save the full health profile (onboarding)',
      description: 'All fields except `medications` are required. Omitted optional fields are cleared.',
      security: secured,
      requestBody: jsonBody({ ...ref('HealthProfile') }),
      responses: { 200: success('Saved', userData), ...pick(400, 401) },
    },
    patch: {
      tags: ['Users'],
      summary: 'Update some health fields',
      description: 'Send only the fields to change. `null` or "" clears a field.',
      security: secured,
      requestBody: jsonBody(ref('HealthProfile')),
      responses: { 200: success('Updated', userData), ...pick(400, 401) },
    },
  },
  '/api/v2/users/me/password': {
    patch: {
      tags: ['Users'],
      summary: 'Change password (signs out other devices)',
      security: secured,
      requestBody: jsonBody({
        type: 'object',
        required: ['currentPassword', 'password', 'confirmPassword'],
        properties: {
          currentPassword: { type: 'string' },
          password: passwordRules,
          confirmPassword: { type: 'string' },
        },
      }),
      responses: {
        200: success('Changed', { type: 'object', properties: { signedOutSessions: { type: 'integer' } } }),
        400: error('Wrong current password (WRONG_PASSWORD) / validation'),
        ...pick(401),
      },
    },
  },
  '/api/v2/users/me/email-change': {
    post: {
      tags: ['Users'],
      summary: 'Request an email change (confirmation link sent to the new address)',
      security: secured,
      requestBody: jsonBody({
        type: 'object',
        required: ['email', 'currentPassword'],
        properties: { email, currentPassword: { type: 'string' } },
      }),
      responses: {
        202: success('Confirmation sent', userData),
        ...pick(400, 401, 409, 429),
        502: error('Email could not be sent'),
      },
    },
    delete: {
      tags: ['Users'],
      summary: 'Cancel a pending email change',
      security: secured,
      responses: { 200: success('Cancelled', userData), ...pick(401) },
    },
  },
  '/api/v2/users/me/avatar': {
    put: {
      tags: ['Users'],
      summary: 'Upload or replace the profile image',
      security: secured,
      requestBody: imageBody('image'),
      responses: { 200: success('Updated', userData), ...pick(400, 401, 413, 502, 503) },
    },
    delete: {
      tags: ['Users'],
      summary: 'Remove the profile image',
      security: secured,
      responses: { 200: success('Removed', userData), ...pick(401) },
    },
  },

  '/api/v2/scans': {
    post: {
      tags: ['Scans'],
      summary: 'Analyze an eye (conjunctiva) photo for signs of anemia',
      description:
        'The photo is auto-rotated, downscaled and stripped of metadata, checked by an eyelid detector, then classified; it is discarded afterwards and only the result is stored in the user history. Borderline classifications (below ROBOFLOW_ANEMIA_MIN_CONFIDENCE) are returned as `inconclusive`. With ROBOFLOW_MOCK=true (development) results are simulated (`simulated: true`) and the `X-Mock-Result` header can force one.',
      security: secured,
      parameters: [
        {
          name: 'X-Mock-Result',
          in: 'header',
          required: false,
          schema: { type: 'string', enum: ['non_anemia', 'anemia', 'inconclusive', 'not_eye'] },
          description: 'Development mock mode only; ignored otherwise.',
        },
      ],
      requestBody: imageBody('image'),
      responses: {
        201: success('Analysis result', {
          type: 'object',
          properties: { scan: ref('Scan'), disclaimer: { type: 'string' } },
        }),
        400: error(
          'No image, not a JPEG/PNG, or an image that cannot be decoded (IMAGE_REQUIRED, INVALID_IMAGE)',
        ),
        403: error('The current disclaimer was not accepted yet (CONSENT_REQUIRED)'),
        422: error('No inner eyelid detected with enough confidence (NOT_AN_EYE_IMAGE)'),
        503: error(
          'Analysis not configured (FEATURE_NOT_CONFIGURED), Roboflow quota reached (UPSTREAM_BUSY) or too many photos being prepared (SERVER_BUSY)',
        ),
        ...pick(401, 413, 429, 502, 504),
      },
    },
    get: {
      tags: ['Scans'],
      summary: 'Scan history (newest first)',
      security: secured,
      parameters: [
        queryParam('page', { type: 'integer', minimum: 1, default: 1 }),
        queryParam('limit', { type: 'integer', minimum: 1, maximum: 50, default: 20 }),
        queryParam(
          'result',
          { type: 'string', enum: ['anemia', 'non_anemia', 'inconclusive'] },
          'Filter by result',
        ),
      ],
      responses: {
        200: success(
          'Scans',
          { type: 'object', properties: { scans: { type: 'array', items: ref('Scan') } } },
          { meta: ref('PageMeta') },
        ),
        ...pick(400, 401),
      },
    },
  },
  '/api/v2/scans/summary': {
    get: {
      tags: ['Scans'],
      summary: 'Counts and latest result for the home screen',
      security: secured,
      responses: {
        200: success('Summary', {
          type: 'object',
          properties: {
            totalScans: { type: 'integer' },
            anemiaResults: { type: 'integer' },
            latestScan: { ...ref('Scan'), nullable: true },
          },
        }),
        ...pick(401),
      },
    },
  },
  '/api/v2/scans/trend': {
    get: {
      tags: ['Scans'],
      summary: 'Results over time, grouped by week or month (for the history chart)',
      security: secured,
      parameters: [
        queryParam(
          'days',
          { type: 'integer', minimum: 7, maximum: 366, default: 90 },
          'How far back to look; the window starts at the beginning of the week/month containing that day',
        ),
        queryParam('bucket', { type: 'string', enum: ['week', 'month'], default: 'week' }),
        queryParam(
          'tz',
          { type: 'string', example: 'Africa/Cairo' },
          "IANA time zone, so buckets follow the user's calendar including daylight saving. In a browser: Intl.DateTimeFormat().resolvedOptions().timeZone. Default UTC.",
        ),
        queryParam(
          'tzOffset',
          { type: 'integer', minimum: -720, maximum: 840 },
          'Fallback for clients without IANA names: fixed minutes east of UTC (180 = UTC+3). Not together with tz.',
        ),
      ],
      responses: { 200: success('Trend', ref('Trend')), ...pick(400, 401) },
    },
  },
  '/api/v2/scans/{scanId}': {
    get: {
      tags: ['Scans'],
      summary: 'One scan (owner only)',
      security: secured,
      parameters: [pathParam('scanId', 'Scan id')],
      responses: {
        200: success('Scan', {
          type: 'object',
          properties: { scan: ref('Scan'), disclaimer: { type: 'string' } },
        }),
        ...pick(400, 401, 404),
      },
    },
    delete: {
      tags: ['Scans'],
      summary: 'Delete one scan (owner only)',
      security: secured,
      parameters: [pathParam('scanId', 'Scan id')],
      responses: { 200: success('Deleted'), ...pick(400, 401, 404) },
    },
  },

  '/api/v2/admin/users': {
    get: {
      tags: ['Admin'],
      summary: 'List users (admin)',
      security: secured,
      parameters: [
        queryParam('page', { type: 'integer', minimum: 1, default: 1 }),
        queryParam('limit', { type: 'integer', minimum: 1, maximum: 50, default: 20 }),
        queryParam('search', { type: 'string' }, 'Matches email or userName'),
        queryParam('confirmed', { type: 'boolean' }),
        queryParam('role', { type: 'string', enum: ['user', 'admin'] }),
      ],
      responses: {
        200: success(
          'Users',
          { type: 'object', properties: { users: { type: 'array', items: ref('User') } } },
          { meta: ref('PageMeta') },
        ),
        ...pick(400, 401, 403),
      },
    },
  },
  '/api/v2/admin/users/{userId}': {
    get: {
      tags: ['Admin'],
      summary: 'One user (admin)',
      security: secured,
      parameters: [pathParam('userId', 'User id')],
      responses: {
        200: success('User', {
          type: 'object',
          properties: { user: ref('User'), scanCount: { type: 'integer' } },
        }),
        ...pick(400, 401, 403, 404),
      },
    },
  },
  '/api/v2/admin/stats': {
    get: {
      tags: ['Admin'],
      summary: 'Aggregate usage numbers (admin)',
      security: secured,
      responses: { 200: success('Stats'), ...pick(401, 403) },
    },
  },

  '/health': {
    get: {
      tags: ['Operations'],
      summary: 'Liveness probe',
      responses: { 200: { description: 'Process is up' } },
    },
  },
  '/ready': {
    get: {
      tags: ['Operations'],
      summary: 'Readiness probe (database)',
      responses: { 200: { description: 'Ready' }, 503: { description: 'Database unreachable' } },
    },
  },
};

// Legacy v1 routes, documented so existing clients can migrate.
const legacyOp = (method, summary, successor, extra = {}) => ({
  [method]: {
    tags: ['Legacy (deprecated)'],
    deprecated: true,
    summary,
    description: `Kept for the original mobile client. Use \`${successor}\` instead.`,
    ...extra,
    responses: extra.responses ?? { 200: { description: 'OK (v1 response shape)' }, ...pick(400, 401) },
  },
});
const legacy = {
  '/auth/register': legacyOp('post', 'Register', 'POST /api/v2/auth/register'),
  '/auth/confirmEmail/{activationCode}': legacyOp(
    'get',
    'Confirm email',
    'GET /api/v2/auth/confirm-email/{token}',
    {
      parameters: [pathParam('activationCode', 'Activation code')],
    },
  ),
  '/auth/login': legacyOp(
    'post',
    'Login → { success, token, refreshToken, expiresIn }',
    'POST /api/v2/auth/login',
  ),
  '/auth/forgetPassword': legacyOp('patch', 'Send reset code', 'POST /api/v2/auth/forgot-password'),
  '/auth/resetPassword': legacyOp(
    'patch',
    'Reset password with { email, forgetCode, password, confirmPassword }',
    'POST /api/v2/auth/reset-password',
  ),
  '/auth': legacyOp('get', 'REMOVED — always 410 Gone', 'GET /api/v2/admin/users', {
    responses: { 410: error('Removed') },
  }),
  '/model': legacyOp(
    'post',
    'Anemia detection (anonymous allowed; saved to history when a token is sent)',
    'POST /api/v2/scans',
    {
      requestBody: imageBody('image'),
    },
  ),
  '/userInfo': legacyOp('post', 'Submit the health profile', 'PUT /api/v2/users/me/health-profile', {
    security: secured,
  }),
  '/userChanges/changeName': legacyOp('patch', 'Change name { name }', 'PATCH /api/v2/users/me', {
    security: secured,
  }),
  '/userChanges/changePassword': legacyOp(
    'patch',
    'Change password (now requires currentPassword)',
    'PATCH /api/v2/users/me/password',
    { security: secured },
  ),
  '/userChanges/changeEmail': legacyOp(
    'patch',
    'Change email (now requires currentPassword + confirmation)',
    'POST /api/v2/users/me/email-change',
    { security: secured },
  ),
  ...Object.fromEntries(
    ['Weight', 'Height', 'Vegetarian', 'B12', 'Illnesses', 'Period', 'Category', 'Medications'].map((f) => [
      `/userChanges/change${f}`,
      legacyOp('patch', `Change ${f.toLowerCase()}`, 'PATCH /api/v2/users/me/health-profile', {
        security: secured,
      }),
    ]),
  ),
  '/userChanges/profileImage': legacyOp(
    'patch',
    'Change profile image (field "changeProfileImage")',
    'PUT /api/v2/users/me/avatar',
    {
      security: secured,
      requestBody: imageBody('changeProfileImage'),
    },
  ),
};

export const openApiSpec = {
  openapi: '3.0.3',
  info: {
    title: `${config.appName} API`,
    version,
    description:
      'Accounts, health profiles and anemia screening from photos of the inner eyelid (conjunctiva).\n\n' +
      'All v1 responses use `{ success, message, data, meta? }`; errors use `{ success: false, message, error: { code, details? }, requestId }`.\n\n' +
      '**Medical disclaimer:** results are model estimates, not a diagnosis.',
  },
  servers: [{ url: config.publicBaseUrl }],
  tags: [
    { name: 'Auth' },
    { name: 'Users' },
    { name: 'Scans' },
    { name: 'Admin' },
    { name: 'Operations' },
    ...(config.legacy.enabled ? [{ name: 'Legacy (deprecated)' }] : []),
  ],
  components: {
    securitySchemes: {
      bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
      refreshCookie: { type: 'apiKey', in: 'cookie', name: 'refresh_token' },
    },
    schemas,
  },
  paths: { ...v1, ...(config.legacy.enabled ? legacy : {}) },
};
