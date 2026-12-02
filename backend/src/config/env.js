import { existsSync } from 'node:fs';
import Joi from 'joi';

/**
 * Legacy variable names used by v1 of this project. They are still accepted so an existing
 * deployment keeps booting after the upgrade, but the new names win when both are present.
 */
const LEGACY_ENV_ALIASES = {
  MONGODB_URI: 'CONNECTED_WITH_DB',
  JWT_ACCESS_SECRET: 'SECRET_KEY',
  BCRYPT_SALT_ROUNDS: 'SALT_ROUNDS',
  SMTP_USER: 'EMAIL',
  SMTP_PASS: 'PASS',
  CLOUDINARY_CLOUD_NAME: 'CLOUD_NAME',
  CLOUDINARY_API_KEY: 'API_KEY',
  CLOUDINARY_API_SECRET: 'API_SECRET',
  ROBOFLOW_API_KEY: 'MODEL_API_KEY',
  LEGACY_TOKEN_PREFIX: 'BEARER_TOKEN',
};

/** Roboflow model id: "<project>/<version>". */
const MODEL_ID = /^[a-z0-9][a-z0-9_-]*\/\d+$/i;

/** Deprecated task-specific Roboflow hosts (still answer, but are being phased out). */
export const LEGACY_ROBOFLOW_HOSTS = Object.freeze([
  'detect.roboflow.com',
  'classify.roboflow.com',
  'outline.roboflow.com',
  'segment.roboflow.com',
]);

const modelUrl = (override, apiUrl, modelId) => override || `${apiUrl.replace(/\/+$/, '')}/${modelId}`;

const booleanish = Joi.boolean().truthy('1', 'yes', 'on').falsy('0', 'no', 'off', '');

const envSchema = Joi.object({
  // Secure by default: when NODE_ENV is not set, production rules apply (strict config checks,
  // no stack traces, closed CORS). Local development sets NODE_ENV=development in .env.
  NODE_ENV: Joi.string().valid('development', 'production', 'test').default('production'),
  PORT: Joi.number().port().default(3000),
  APP_NAME: Joi.string().trim().max(60).default('Anemia Check'),
  // Required in production: it is the host used in email links.
  PUBLIC_BASE_URL: Joi.string()
    .uri({ scheme: ['http', 'https'] })
    .when('NODE_ENV', { is: 'production', then: Joi.required() }),
  TRUST_PROXY: Joi.alternatives().try(Joi.number().integer().min(0), booleanish, Joi.string()).default(false),
  CORS_ORIGINS: Joi.string().allow('').default(''),
  // Web frontend: email links open pages there, and its origin is allowed by CORS automatically.
  FRONTEND_URL: Joi.string().uri({ scheme: ['http', 'https'] }),
  // Where /api/v2 puts the refresh token: an httpOnly cookie (web), the JSON body (native
  // apps), or both. The legacy v1 routes always use the body.
  REFRESH_TOKEN_TRANSPORT: Joi.string().valid('cookie', 'body', 'both').default('cookie'),
  // "strict" works when the frontend and the API share a site (app.example.com + api.example.com,
  // or the frontend proxies /api). Use "none" only for cross-site setups (requires HTTPS).
  REFRESH_COOKIE_SAMESITE: Joi.string().valid('strict', 'lax', 'none').default('strict'),
  REFRESH_COOKIE_SECURE: booleanish,

  MONGODB_URI: Joi.string()
    .uri({ scheme: ['mongodb', 'mongodb+srv'] })
    .required(),
  MONGODB_AUTO_INDEX: booleanish.default(true),

  JWT_ACCESS_SECRET: Joi.string()
    .min(16)
    .when('NODE_ENV', { is: 'production', then: Joi.string().min(32) })
    .required(),
  // Always with a unit (a bare "900" would mean 900 ms to jsonwebtoken): 60s to 1 day.
  JWT_ACCESS_EXPIRES_IN: Joi.string()
    .pattern(/^\d+[smhd]$/)
    .custom((value, helpers) => {
      const seconds = durationToSeconds(value);
      return seconds >= 60 && seconds <= 86_400
        ? value
        : helpers.message('"JWT_ACCESS_EXPIRES_IN" must be between 60s and 1d');
    })
    .messages({ 'string.pattern.base': '"JWT_ACCESS_EXPIRES_IN" must look like 15m, 1h or 900s' })
    .default('15m'),
  REFRESH_TOKEN_TTL_DAYS: Joi.number().integer().min(1).max(365).default(30),
  BCRYPT_SALT_ROUNDS: Joi.number().integer().min(4).max(15).default(12),

  MAIL_TRANSPORT: Joi.string().valid('smtp', 'json'),
  SMTP_HOST: Joi.string().default('smtp.gmail.com'),
  SMTP_PORT: Joi.number().port().default(465),
  SMTP_SECURE: booleanish.default(true),
  SMTP_USER: Joi.string().allow(''),
  SMTP_PASS: Joi.string().allow(''),
  MAIL_FROM: Joi.string().allow(''),

  CLOUDINARY_CLOUD_NAME: Joi.string().allow(''),
  CLOUDINARY_API_KEY: Joi.string().allow(''),
  CLOUDINARY_API_SECRET: Joi.string().allow(''),
  CLOUDINARY_FOLDER: Joi.string().default('anemia-app'),

  // "local" uses the fix4 model served by ml/server.py instead of Roboflow.
  MODEL_PROVIDER: Joi.string().valid('roboflow', 'local').default('roboflow'),
  LOCAL_MODEL_URL: Joi.string().uri({ scheme: ['http', 'https'] }).default('http://127.0.0.1:5000'),
  LOCAL_ANEMIA_MIN_CONFIDENCE: Joi.number().min(0).max(1).default(0),
  ROBOFLOW_API_KEY: Joi.string().allow(''),
  // Roboflow's unified Serverless API. The task-specific hosts used by v1
  // (detect.roboflow.com, classify.roboflow.com) are deprecated.
  ROBOFLOW_API_URL: Joi.string()
    .uri({ scheme: ['https'] })
    .default('https://serverless.roboflow.com'),
  // "<project>/<version>" as shown on the model's Deploy page in Roboflow.
  ROBOFLOW_EYE_MODEL: Joi.string()
    .trim()
    .pattern(MODEL_ID)
    .default('conjunctiva-ni8kz/2')
    .messages({ 'string.pattern.base': 'ROBOFLOW_EYE_MODEL must look like "project-id/1"' }),
  ROBOFLOW_ANEMIA_MODEL: Joi.string()
    .trim()
    .pattern(MODEL_ID)
    .default('anemia-detection-kfskz/1')
    .messages({ 'string.pattern.base': 'ROBOFLOW_ANEMIA_MODEL must look like "project-id/1"' }),
  // Optional full-URL overrides (the 2.0–2.2 variable names); they win over API_URL + MODEL.
  ROBOFLOW_EYE_MODEL_URL: Joi.string()
    .uri({ scheme: ['https'] })
    .allow(''),
  ROBOFLOW_ANEMIA_MODEL_URL: Joi.string()
    .uri({ scheme: ['https'] })
    .allow(''),
  // Below these confidences the answer is treated as "not an eye photo" / "inconclusive".
  ROBOFLOW_EYE_MIN_CONFIDENCE: Joi.number().min(0).max(1).default(0.5),
  ROBOFLOW_ANEMIA_MIN_CONFIDENCE: Joi.number().min(0).max(1).default(0.6),
  // Photos are auto-rotated and downscaled to this longest side before analysis.
  ROBOFLOW_IMAGE_MAX_SIDE: Joi.number().integer().min(256).max(4096).default(1024),
  // Time budget for one whole analysis (both models, including one retry). Keep it below the
  // host's request limit (Vercel functions here: 30 s).
  ROBOFLOW_TIMEOUT_MS: Joi.number().integer().min(1000).max(60000).default(25000),
  // Development only: fake, deterministic model answers (no API key, no cost).
  ROBOFLOW_MOCK: booleanish.default(false),
  ROBOFLOW_MOCK_DELAY_MS: Joi.number().integer().min(0).max(10000).default(800),

  UPLOAD_MAX_BYTES: Joi.number()
    .integer()
    .min(10 * 1024)
    .max(20 * 1024 * 1024)
    .default(5 * 1024 * 1024),
  LOG_LEVEL: Joi.string().valid('fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent').default('info'),
  RATE_LIMIT_ENABLED: booleanish.default(true),
  ENABLE_API_DOCS: booleanish.default(true),
  ENABLE_LEGACY_ROUTES: booleanish.default(true),
  LEGACY_TOKEN_PREFIX: Joi.string().allow('').default(''),
}).unknown(true);

/**
 * Over HTTPS the cookie uses the `__Host-` prefix: the browser then guarantees it was set by
 * this exact host (no Domain attribute, Path=/, Secure), so a sibling subdomain cannot plant
 * or shadow it. Plain-http local development cannot use the prefix, so there the cookie is
 * scoped to the auth endpoints instead.
 */
const refreshCookieSettings = ({ sameSite, secure }) =>
  secure
    ? { name: '__Host-refresh_token', path: '/', sameSite, secure }
    : { name: 'refresh_token', path: '/api/v2/auth', sameSite, secure };

const UNIT_SECONDS = { s: 1, m: 60, h: 3600, d: 86_400 };
const durationToSeconds = (value) => Number(value.slice(0, -1)) * UNIT_SECONDS[value.at(-1)];

/** Values copied from docs/examples must never sign production tokens. */
const PLACEHOLDER_SECRET =
  /change[-_ ]?me|your[-_ ]?(jwt[-_ ]?)?secret|example|placeholder|^(secret|password)\d*$/i;
const looksLikePlaceholder = (secret) => PLACEHOLDER_SECRET.test(secret) || new Set(secret).size < 12;

/**
 * Builds the typed application config from a plain env object.
 * Exported separately from the singleton so it can be unit-tested.
 */
export const buildConfig = (source = process.env) => {
  // An empty value (`KEY=` in .env) means "not set", so the default applies.
  const env = Object.fromEntries(Object.entries(source).filter(([, v]) => v !== ''));
  const usedLegacyNames = [];

  for (const [modern, legacy] of Object.entries(LEGACY_ENV_ALIASES)) {
    if (env[modern] === undefined && env[legacy] !== undefined) {
      env[modern] = env[legacy];
      usedLegacyNames.push(`${legacy} -> ${modern}`);
    }
  }
  // v1 used NODE_ENV=dev in places.
  if (env.NODE_ENV === 'dev') env.NODE_ENV = 'development';

  const { value, error } = envSchema.validate(env, { abortEarly: false, convert: true });
  if (error) {
    const details = error.details.map((d) => `  - ${d.message}`).join('\n');
    throw new Error(`Invalid environment configuration:\n${details}`);
  }

  const isProduction = value.NODE_ENV === 'production';
  const isTest = value.NODE_ENV === 'test';
  const smtpConfigured = Boolean(value.SMTP_USER && value.SMTP_PASS);
  const mailTransport = value.MAIL_TRANSPORT ?? (smtpConfigured ? 'smtp' : 'json');

  const productionProblems = [];
  if (isProduction && mailTransport !== 'smtp') {
    productionProblems.push('SMTP_USER and SMTP_PASS are required in production');
  }
  if (isProduction && value.ROBOFLOW_MOCK) {
    productionProblems.push('ROBOFLOW_MOCK cannot be enabled in production');
  }
  if (isProduction && looksLikePlaceholder(value.JWT_ACCESS_SECRET)) {
    productionProblems.push('JWT_ACCESS_SECRET looks like a placeholder; generate a random value');
  }
  if (isProduction && value.REFRESH_COOKIE_SECURE === false) {
    productionProblems.push('REFRESH_COOKIE_SECURE cannot be false in production');
  }
  // Trusted browser origins receive the refresh cookie; in production they must be real HTTPS sites.
  const browserOrigins = [
    ...value.CORS_ORIGINS.split(',').map((o) => o.trim()),
    ...(value.FRONTEND_URL ? [value.FRONTEND_URL] : []),
  ].filter((o) => o && o !== '*');
  for (const origin of isProduction ? browserOrigins : []) {
    const { protocol, hostname } = new URL(origin);
    if (protocol !== 'https:' || ['localhost', '127.0.0.1', '[::1]'].includes(hostname)) {
      productionProblems.push(
        `"${origin}" must be a public https origin in production (FRONTEND_URL / CORS_ORIGINS)`,
      );
    }
  }
  if (productionProblems.length) {
    throw new Error(
      `Invalid environment configuration:\n${productionProblems.map((p) => `  - ${p}`).join('\n')}`,
    );
  }

  return Object.freeze({
    env: value.NODE_ENV,
    isProduction,
    isTest,
    isDevelopment: value.NODE_ENV === 'development',
    port: value.PORT,
    appName: value.APP_NAME,
    publicBaseUrl: (value.PUBLIC_BASE_URL ?? `http://localhost:${value.PORT}`).replace(/\/+$/, ''),
    // Hop count, boolean or an Express trust-proxy string (e.g. "loopback").
    trustProxy: value.TRUST_PROXY,
    corsOrigins: [
      ...new Set([
        ...value.CORS_ORIGINS.split(',')
          .map((origin) => origin.trim().replace(/\/+$/, ''))
          .filter(Boolean),
        ...(value.FRONTEND_URL ? [new URL(value.FRONTEND_URL).origin] : []),
      ]),
    ],
    web: {
      frontendUrl: value.FRONTEND_URL ? value.FRONTEND_URL.replace(/\/+$/, '') : undefined,
      refreshTransport: value.REFRESH_TOKEN_TRANSPORT,
      cookie: refreshCookieSettings({
        sameSite: value.REFRESH_COOKIE_SAMESITE,
        secure: value.REFRESH_COOKIE_SAMESITE === 'none' || (value.REFRESH_COOKIE_SECURE ?? isProduction),
      }),
    },
    mongo: {
      uri: value.MONGODB_URI,
      autoIndex: value.MONGODB_AUTO_INDEX,
    },
    auth: {
      accessSecret: value.JWT_ACCESS_SECRET,
      accessExpiresIn: value.JWT_ACCESS_EXPIRES_IN,
      refreshTokenTtlDays: value.REFRESH_TOKEN_TTL_DAYS,
      bcryptRounds: value.BCRYPT_SALT_ROUNDS,
      activationTtlHours: 24,
      resetCodeTtlMinutes: 10,
      resetCodeMaxAttempts: 5,
      emailChangeTtlHours: 24,
      refreshReuseGraceSeconds: 30,
      issuer: 'anemia-detection-api',
      audience: 'anemia-detection-app',
    },
    mail: {
      transport: mailTransport,
      host: value.SMTP_HOST,
      port: value.SMTP_PORT,
      secure: value.SMTP_SECURE,
      user: value.SMTP_USER || undefined,
      pass: value.SMTP_PASS || undefined,
      from:
        value.MAIL_FROM ||
        value.SMTP_USER ||
        `no-reply@${value.APP_NAME.replace(/\s+/g, '').toLowerCase()}.local`,
    },
    cloudinary: {
      cloudName: value.CLOUDINARY_CLOUD_NAME || undefined,
      apiKey: value.CLOUDINARY_API_KEY || undefined,
      apiSecret: value.CLOUDINARY_API_SECRET || undefined,
      folder: value.CLOUDINARY_FOLDER,
      enabled: Boolean(
        value.CLOUDINARY_CLOUD_NAME && value.CLOUDINARY_API_KEY && value.CLOUDINARY_API_SECRET,
      ),
    },
    modelProvider: value.MODEL_PROVIDER,
    localModel: { url: value.LOCAL_MODEL_URL, minConfidence: value.LOCAL_ANEMIA_MIN_CONFIDENCE },
    roboflow: (() => {
      const eyeModelUrl = modelUrl(
        value.ROBOFLOW_EYE_MODEL_URL,
        value.ROBOFLOW_API_URL,
        value.ROBOFLOW_EYE_MODEL,
      );
      const anemiaModelUrl = modelUrl(
        value.ROBOFLOW_ANEMIA_MODEL_URL,
        value.ROBOFLOW_API_URL,
        value.ROBOFLOW_ANEMIA_MODEL,
      );
      return {
        apiKey: value.ROBOFLOW_API_KEY || undefined,
        eyeModelUrl,
        anemiaModelUrl,
        // Hosts Roboflow has deprecated; the server logs a warning at startup when one is used.
        legacyHosts: [
          ...new Set(
            [eyeModelUrl, anemiaModelUrl]
              .map((url) => new URL(url).hostname)
              .filter((host) => LEGACY_ROBOFLOW_HOSTS.includes(host)),
          ),
        ],
        eyeMinConfidence: value.ROBOFLOW_EYE_MIN_CONFIDENCE,
        anemiaMinConfidence: value.ROBOFLOW_ANEMIA_MIN_CONFIDENCE,
        imageMaxSide: value.ROBOFLOW_IMAGE_MAX_SIDE,
        timeoutMs: value.ROBOFLOW_TIMEOUT_MS,
        mock: value.ROBOFLOW_MOCK,
        mockDelayMs: value.ROBOFLOW_MOCK_DELAY_MS,
      };
    })(),
    uploads: {
      maxBytes: value.UPLOAD_MAX_BYTES,
    },
    logLevel: isTest && !source.LOG_LEVEL ? 'silent' : value.LOG_LEVEL,
    // Mutable on purpose: tests toggle rate limiting on for the rate-limit suite only.
    rateLimit: { enabled: value.RATE_LIMIT_ENABLED },
    apiDocsEnabled: value.ENABLE_API_DOCS,
    legacy: {
      enabled: value.ENABLE_LEGACY_ROUTES,
      tokenPrefix: value.LEGACY_TOKEN_PREFIX,
    },
    usedLegacyNames: Object.freeze(usedLegacyNames),
  });
};

// Local development convenience: load `.env` if present (Node >= 20.12 has this built in).
// Tests never read `.env`, so they cannot accidentally point at a real database.
if (process.env.NODE_ENV !== 'test' && existsSync('.env')) {
  process.loadEnvFile('.env');
}

export const config = buildConfig(process.env);
