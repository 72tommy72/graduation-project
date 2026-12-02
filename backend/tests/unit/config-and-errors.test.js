import { describe, expect, it } from 'vitest';
import mongoose from 'mongoose';
import multer from 'multer';
import jwt from 'jsonwebtoken';
import { buildConfig } from '../../src/config/env.js';
import { normalizeError } from '../../src/common/middleware/error-handler.js';
import { AppError } from '../../src/common/errors/AppError.js';
import { toPublicUser } from '../../src/modules/users/user.serializer.js';

const baseEnv = {
  NODE_ENV: 'development',
  MONGODB_URI: 'mongodb://localhost:27017/app',
  JWT_ACCESS_SECRET: 'a-development-secret-123',
};

describe('buildConfig', () => {
  it('calls the Roboflow Serverless API by default and flags deprecated hosts', () => {
    const defaults = buildConfig(baseEnv).roboflow;
    expect(defaults).toMatchObject({
      eyeModelUrl: 'https://serverless.roboflow.com/conjunctiva-ni8kz/2',
      anemiaModelUrl: 'https://serverless.roboflow.com/anemia-detection-kfskz/1',
      legacyHosts: [],
      eyeMinConfidence: 0.5,
      anemiaMinConfidence: 0.6,
      imageMaxSide: 1024,
    });

    const retrained = buildConfig({
      ...baseEnv,
      ROBOFLOW_API_URL: 'https://serverless.roboflow.com/',
      ROBOFLOW_ANEMIA_MODEL: 'my-anemia-model/3',
      ROBOFLOW_ANEMIA_MIN_CONFIDENCE: '0.7',
    }).roboflow;
    expect(retrained.anemiaModelUrl).toBe('https://serverless.roboflow.com/my-anemia-model/3');
    expect(retrained.anemiaMinConfidence).toBe(0.7);

    const old = buildConfig({
      ...baseEnv,
      ROBOFLOW_EYE_MODEL_URL: 'https://detect.roboflow.com/conjunctiva-ni8kz/2',
      ROBOFLOW_ANEMIA_MODEL_URL: 'https://classify.roboflow.com/anemia-detection-kfskz/1',
    }).roboflow;
    expect(old.eyeModelUrl).toBe('https://detect.roboflow.com/conjunctiva-ni8kz/2');
    expect(old.legacyHosts).toEqual(['detect.roboflow.com', 'classify.roboflow.com']);

    expect(() => buildConfig({ ...baseEnv, ROBOFLOW_EYE_MODEL: 'https://detect.roboflow.com/x/1' })).toThrow(
      /ROBOFLOW_EYE_MODEL must look like/,
    );
    expect(() => buildConfig({ ...baseEnv, ROBOFLOW_ANEMIA_MIN_CONFIDENCE: '1.5' })).toThrow(
      /ROBOFLOW_ANEMIA_MIN_CONFIDENCE/,
    );
  });

  it('applies defaults', () => {
    const config = buildConfig(baseEnv);
    expect(config.port).toBe(3000);
    expect(config.auth.bcryptRounds).toBe(12);
    expect(config.mail.transport).toBe('json');
    expect(config.publicBaseUrl).toBe('http://localhost:3000');
    expect(config.cloudinary.enabled).toBe(false);
  });

  it('accepts the v1 variable names and reports them', () => {
    const config = buildConfig({
      CONNECTED_WITH_DB: 'mongodb://localhost:27017/legacy',
      SECRET_KEY: 'legacy-secret-value-1234',
      SALT_ROUNDS: '10',
      MODEL_API_KEY: 'rf-key',
      BEARER_TOKEN: 'Ahmed__',
      NODE_ENV: 'dev',
    });
    expect(config.mongo.uri).toBe('mongodb://localhost:27017/legacy');
    expect(config.auth.bcryptRounds).toBe(10);
    expect(config.roboflow.apiKey).toBe('rf-key');
    expect(config.legacy.tokenPrefix).toBe('Ahmed__');
    expect(config.env).toBe('development');
    expect(config.usedLegacyNames).toContain('SECRET_KEY -> JWT_ACCESS_SECRET');
  });

  it('prefers the new variable names over the legacy ones', () => {
    const config = buildConfig({ ...baseEnv, CONNECTED_WITH_DB: 'mongodb://old:27017/x' });
    expect(config.mongo.uri).toBe(baseEnv.MONGODB_URI);
  });

  it('fails fast with every problem listed', () => {
    expect(() => buildConfig({})).toThrow(/MONGODB_URI[\s\S]*JWT_ACCESS_SECRET/);
  });

  const prod = {
    ...baseEnv,
    NODE_ENV: 'production',
    JWT_ACCESS_SECRET: 'q8Z3vN1xL0pR7tY4wK9eB2mC6hJ5sD1aG3fV8uXz',
    SMTP_USER: 'a',
    SMTP_PASS: 'b',
    PUBLIC_BASE_URL: 'https://api.example.com',
  };

  it('requires a strong secret, SMTP credentials and a public URL in production', () => {
    expect(buildConfig(prod).mail.transport).toBe('smtp');
    expect(() => buildConfig({ ...prod, JWT_ACCESS_SECRET: 'short-secret-1234' })).toThrow(
      /JWT_ACCESS_SECRET/,
    );
    expect(() => buildConfig({ ...prod, SMTP_USER: '', SMTP_PASS: '' })).toThrow(/SMTP_USER/);
    expect(() => buildConfig({ ...prod, PUBLIC_BASE_URL: undefined })).toThrow(/PUBLIC_BASE_URL/);
  });

  it('rejects placeholder or low-entropy secrets in production', () => {
    for (const secret of [
      'change-me-to-a-long-random-string',
      'x'.repeat(40),
      'your_jwt_secret_your_jwt_secret_123',
    ]) {
      expect(() => buildConfig({ ...prod, JWT_ACCESS_SECRET: secret })).toThrow(/placeholder/);
    }
  });

  it('defaults to production rules when NODE_ENV is not set', () => {
    const withoutNodeEnv = { ...prod };
    delete withoutNodeEnv.NODE_ENV;
    expect(buildConfig(withoutNodeEnv).isProduction).toBe(true);
    expect(() =>
      buildConfig({ MONGODB_URI: baseEnv.MONGODB_URI, JWT_ACCESS_SECRET: baseEnv.JWT_ACCESS_SECRET }),
    ).toThrow(/PUBLIC_BASE_URL/);
  });

  it('requires a unit and a sane range for the access-token lifetime', () => {
    expect(buildConfig({ ...baseEnv, JWT_ACCESS_EXPIRES_IN: '1h' }).auth.accessExpiresIn).toBe('1h');
    for (const bad of ['900', 'abc', '5s', '2d']) {
      expect(() => buildConfig({ ...baseEnv, JWT_ACCESS_EXPIRES_IN: bad })).toThrow(/JWT_ACCESS_EXPIRES_IN/);
    }
  });

  it('treats empty values as unset, so the shipped .env.example boots as-is', async () => {
    const { readFile } = await import('node:fs/promises');
    const { parseEnv } = await import('node:util');
    const example = parseEnv(await readFile(new URL('../../.env.example', import.meta.url), 'utf8'));
    const config = buildConfig(example);
    expect(config.env).toBe('development');
    expect(config.mail.transport).toBe('json');
    expect(config.cloudinary.enabled).toBe(false);
  });

  it('configures the web frontend: CORS origin, cookie transport and cookie flags', () => {
    const dev = buildConfig({
      ...baseEnv,
      FRONTEND_URL: 'http://localhost:5173/',
      CORS_ORIGINS: 'https://a.com',
    });
    expect(dev.corsOrigins).toEqual(['https://a.com', 'http://localhost:5173']);
    expect(dev.web).toMatchObject({
      frontendUrl: 'http://localhost:5173',
      refreshTransport: 'cookie',
      cookie: { name: 'refresh_token', path: '/api/v2/auth', sameSite: 'strict', secure: false },
    });
    expect(buildConfig(prod).web.cookie).toMatchObject({
      name: '__Host-refresh_token',
      path: '/',
      secure: true,
    });
    expect(buildConfig({ ...baseEnv, REFRESH_COOKIE_SAMESITE: 'none' }).web.cookie).toMatchObject({
      name: '__Host-refresh_token',
      secure: true,
    });
    expect(() => buildConfig({ ...baseEnv, REFRESH_TOKEN_TRANSPORT: 'header' })).toThrow(
      /REFRESH_TOKEN_TRANSPORT/,
    );
  });

  it('refuses insecure browser origins and an insecure cookie in production', () => {
    expect(() => buildConfig({ ...prod, FRONTEND_URL: 'http://app.example.com' })).toThrow(
      /public https origin/,
    );
    expect(() => buildConfig({ ...prod, FRONTEND_URL: 'https://localhost:5173' })).toThrow(
      /public https origin/,
    );
    expect(() => buildConfig({ ...prod, CORS_ORIGINS: 'http://localhost:5173' })).toThrow(
      /public https origin/,
    );
    expect(() => buildConfig({ ...prod, REFRESH_COOKIE_SECURE: 'false' })).toThrow(/REFRESH_COOKIE_SECURE/);
    expect(
      buildConfig({ ...prod, FRONTEND_URL: 'https://app.example.com', CORS_ORIGINS: '*' }).corsOrigins,
    ).toEqual(['*', 'https://app.example.com']);
  });

  it('allows the Roboflow mock only outside production', () => {
    expect(buildConfig({ ...baseEnv, ROBOFLOW_MOCK: 'true' }).roboflow.mock).toBe(true);
    expect(() => buildConfig({ ...prod, ROBOFLOW_MOCK: 'true' })).toThrow(/ROBOFLOW_MOCK/);
  });

  it('parses the CORS allow-list', () => {
    const config = buildConfig({ ...baseEnv, CORS_ORIGINS: 'https://a.com, https://b.com ,' });
    expect(config.corsOrigins).toEqual(['https://a.com', 'https://b.com']);
  });
});

describe('normalizeError', () => {
  it('keeps AppErrors as they are', () => {
    const err = AppError.conflict('x', 'Y');
    expect(normalizeError(err)).toBe(err);
  });

  it('maps library errors to client errors', () => {
    expect(normalizeError(new multer.MulterError('LIMIT_FILE_SIZE')).statusCode).toBe(413);
    expect(normalizeError(new mongoose.Error.CastError('ObjectId', 'x', '_id')).statusCode).toBe(400);
    expect(
      normalizeError(Object.assign(new Error('dup'), { code: 11000, keyPattern: { email: 1 } })),
    ).toMatchObject({
      statusCode: 409,
      code: 'EMAIL_IN_USE',
    });
    expect(normalizeError(new jwt.TokenExpiredError('jwt expired', new Date())).code).toBe('TOKEN_EXPIRED');
    expect(normalizeError(new jwt.JsonWebTokenError('bad')).code).toBe('TOKEN_INVALID');
    expect(normalizeError(Object.assign(new SyntaxError('x'), { type: 'entity.parse.failed' })).code).toBe(
      'INVALID_JSON',
    );
  });

  it('turns unknown errors into a 500 and keeps the cause', () => {
    const cause = new TypeError('boom');
    const normalized = normalizeError(cause);
    expect(normalized.statusCode).toBe(500);
    expect(normalized.cause).toBe(cause);
  });
});

describe('toPublicUser', () => {
  it('never exposes secrets', () => {
    const publicUser = toPublicUser({
      _id: 'abc',
      userName: 'x',
      email: 'x@example.com',
      password: 'hash',
      activationTokenHash: 'h',
      passwordReset: { codeHash: 'c' },
      emailChangeTokenHash: 'e',
      weight: 70,
    });
    const json = JSON.stringify(publicUser);
    for (const secret of ['hash', 'codeHash', 'activationTokenHash', 'emailChangeTokenHash', 'password']) {
      expect(json).not.toContain(secret);
    }
    expect(publicUser.healthProfile.weight).toBe(70);
    expect(publicUser.healthProfileComplete).toBe(false);
  });
});
