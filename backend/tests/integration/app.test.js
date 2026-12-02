import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  api,
  bearer,
  createLoggedInUser,
  expectError,
  login,
  makeAdmin,
  uniqueEmail,
  useTestDatabase,
} from '../helpers.js';
import { safeUrl } from '../../src/app.js';
import { config } from '../../src/config/env.js';
import { openApiSpec } from '../../src/docs/openapi.js';

useTestDatabase();

describe('platform behaviour', () => {
  it('serves health, readiness and root', async () => {
    const health = await api().get('/health').expect(200);
    expect(health.body).toMatchObject({ status: 'ok', version: expect.stringMatching(/^\d+\.\d+\.\d+$/) });
    const ready = await api().get('/ready').expect(200);
    expect(ready.body.checks.database).toBe('up');
    const root = await api().get('/').expect(200);
    expect(root.body.data.apiBase).toBe('/api/v2');
  });

  it('returns a consistent 404 with a request id and no stack trace', async () => {
    const res = await api().get('/does-not-exist');
    expectError(res, 404, 'ROUTE_NOT_FOUND');
    expect(res.headers['x-request-id']).toBe(res.body.requestId);
    expect(JSON.stringify(res.body)).not.toContain('stack');
  });

  it('echoes a valid incoming X-Request-Id', async () => {
    const res = await api().get('/health').set('X-Request-Id', 'client-req-12345');
    expect(res.headers['x-request-id']).toBe('client-req-12345');
    const bad = await api().get('/health').set('X-Request-Id', '<script>');
    expect(bad.headers['x-request-id']).not.toBe('<script>');
  });

  it('rejects malformed JSON with 400', async () => {
    const res = await api()
      .post('/api/v2/auth/login')
      .set('Content-Type', 'application/json')
      .send('{"email":');
    expectError(res, 400, 'INVALID_JSON');
  });

  it('sets security headers and hides the framework', async () => {
    const res = await api().get('/health');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['content-security-policy']).toBeTruthy();
    expect(res.headers['x-powered-by']).toBeUndefined();
  });

  it('only allows configured browser origins', async () => {
    const res = await api().get('/health').set('Origin', 'https://evil.example');
    expect(res.headers['access-control-allow-origin']).toBeUndefined();
    const noOrigin = await api().get('/health');
    expect(noOrigin.status).toBe(200);
  });

  it('serves the OpenAPI document', async () => {
    const res = await api().get('/docs.json').expect(200);
    expect(res.body.openapi).toBe('3.0.3');
  });
});

describe('OpenAPI spec matches the real routes', () => {
  const dummyId = '66f2a1c4e4b0a1b2c3d4e5f6';
  const cases = Object.entries(openApiSpec.paths).flatMap(([path, ops]) =>
    Object.keys(ops).map((method) => [method.toUpperCase(), path]),
  );

  // Requests carry a fresh admin session, so auth middleware cannot mask a missing route
  // (without a token every protected path, real or not, would answer 401).
  let adminCredentials;
  beforeEach(async () => {
    const admin = await createLoggedInUser();
    await makeAdmin(admin.user.id);
    adminCredentials = admin.credentials;
  });

  it.each(cases)('%s %s exists', async (method, path) => {
    const { tokens } = await login(adminCredentials.email);
    const url = path.replace(/\{[^}]+\}/g, (m) => (/id/i.test(m) ? dummyId : 'x'.repeat(24)));
    const request = api()[method.toLowerCase()](url);
    const res = await request.set(bearer(tokens.accessToken)).set('token', `Legacy__${tokens.accessToken}`);
    // The admin session must get past authentication, so a missing route cannot hide behind a 401.
    expect(['TOKEN_MISSING', 'TOKEN_INVALID', 'SESSION_REVOKED']).not.toContain(res.body?.error?.code);
    expect(res.body?.error?.code).not.toBe('ROUTE_NOT_FOUND');
  });

  it('the check itself detects a missing route', async () => {
    const { tokens } = await login(adminCredentials.email);
    const res = await api().get('/api/v2/scans/summary/not-a-route').set(bearer(tokens.accessToken));
    expect(res.body.error.code).toBe('ROUTE_NOT_FOUND');
  });
});

describe('access log hygiene', () => {
  it('masks email-link tokens in logged URLs', () => {
    expect(safeUrl('/api/v2/auth/confirm-email/abc123?x=1')).toBe(
      '/api/v2/auth/confirm-email/[REDACTED]?x=1',
    );
    expect(safeUrl('/api/v2/auth/confirm-email-change/tok')).toBe(
      '/api/v2/auth/confirm-email-change/[REDACTED]',
    );
    expect(safeUrl('/auth/confirmEmail/legacy')).toBe('/auth/confirmEmail/[REDACTED]');
    expect(safeUrl('/api/v2/scans')).toBe('/api/v2/scans');
  });
});

describe('rate limiting', () => {
  afterEach(() => {
    config.rateLimit.enabled = false;
  });

  it('limits repeated login attempts per IP + email', async () => {
    config.rateLimit.enabled = true;
    const email = uniqueEmail('limited');
    let last;
    for (let i = 0; i < 11; i += 1) {
      last = await api().post('/api/v2/auth/login').send({ email, password: 'Wrong1234' });
    }
    expectError(last, 429, 'RATE_LIMITED');
    expect(last.headers.ratelimit ?? last.headers['ratelimit-policy']).toBeTruthy();

    const otherEmail = await api()
      .post('/api/v2/auth/login')
      .send({ email: uniqueEmail(), password: 'Wrong1234' });
    expect(otherEmail.status).toBe(401);
  });

  it('caps email-sending requests per IP even when the target address changes', async () => {
    config.rateLimit.enabled = true;
    let last;
    for (let i = 0; i < 31; i += 1) {
      last = await api()
        .post('/api/v2/auth/forgot-password')
        .send({ email: uniqueEmail('rotating') });
    }
    expectError(last, 429, 'RATE_LIMITED');
  });

  it('limits wrong current-password attempts per user', async () => {
    const { auth } = await createLoggedInUser();
    config.rateLimit.enabled = true;
    let last;
    for (let i = 0; i < 11; i += 1) {
      last = await api()
        .delete('/api/v2/users/me')
        .set(auth)
        .send({ password: `Wrong${i}` });
    }
    expectError(last, 429, 'RATE_LIMITED');
    config.rateLimit.enabled = false;
    await api().get('/api/v2/users/me').set(auth).expect(200);
  });
});
