import request from 'supertest';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import {
  api,
  app,
  bearer,
  confirmUser,
  expectError,
  nextEmail,
  PASSWORD,
  registerUser,
  uniqueEmail,
  useTestDatabase,
} from '../helpers.js';
import { config } from '../../src/config/env.js';

useTestDatabase();

const FRONTEND = 'https://app.example.com';

/** Web browser behaviour: supertest agent = cookie jar. */
const browser = () => request.agent(app);

const cookieFrom = (res) => (res.headers['set-cookie'] ?? []).find((c) => c.startsWith('refresh_token='));

const signUpAndLogin = async (agent) => {
  const credentials = await registerUser();
  await confirmUser(credentials.email);
  const res = await agent
    .post('/api/v2/auth/login')
    .send({ email: credentials.email, password: credentials.password })
    .expect(200);
  return { credentials, res, accessToken: res.body.data.tokens.accessToken };
};

describe('web frontend: refresh token in an httpOnly cookie (production default)', () => {
  beforeAll(() => {
    config.web.refreshTransport = 'cookie';
    config.corsOrigins.push(FRONTEND);
  });
  afterAll(() => {
    config.web.refreshTransport = 'both';
    config.corsOrigins.splice(config.corsOrigins.indexOf(FRONTEND), 1);
  });

  it('login sets a scoped httpOnly cookie and keeps the refresh token out of the JSON', async () => {
    const { res } = await signUpAndLogin(browser());
    const cookie = cookieFrom(res);
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/Path=\/api\/v2\/auth/);
    expect(cookie).toMatch(/SameSite=Strict/i);
    expect(cookie).toMatch(/Expires=/);

    const { tokens } = res.body.data;
    expect(tokens.accessToken).toBeTruthy();
    expect(tokens.refreshTokenExpiresAt).toBeTruthy();
    expect(tokens).not.toHaveProperty('refreshToken');
  });

  it('refresh works from the cookie alone and rotates it', async () => {
    const agent = browser();
    const { res: loginRes } = await signUpAndLogin(agent);
    const first = cookieFrom(loginRes);

    const refreshed = await agent.post('/api/v2/auth/refresh').set('Origin', FRONTEND).send({}).expect(200);
    const second = cookieFrom(refreshed);
    expect(second).toBeTruthy();
    expect(second).not.toBe(first);
    expect(refreshed.body.data.tokens).not.toHaveProperty('refreshToken');
    await api().get('/api/v2/users/me').set(bearer(refreshed.body.data.tokens.accessToken)).expect(200);

    // The allowed origin gets credentialed CORS headers.
    expect(refreshed.headers['access-control-allow-origin']).toBe(FRONTEND);
    expect(refreshed.headers['access-control-allow-credentials']).toBe('true');
  });

  it('ignores a genuine refresh token sent in the body when only cookies are allowed', async () => {
    // Obtain a real body token by logging in while the API also returns it in JSON...
    config.web.refreshTransport = 'both';
    const { res } = await signUpAndLogin(api());
    const bodyToken = res.body.data.tokens.refreshToken;
    expect(bodyToken).toBeTruthy();
    // ...then switch back to cookie-only: the same token in the body must not be accepted.
    config.web.refreshTransport = 'cookie';
    const refused = await api().post('/api/v2/auth/refresh').send({ refreshToken: bodyToken });
    expectError(refused, 401, 'REFRESH_TOKEN_INVALID');
    expect(refused.body.message).toMatch(/missing/i);
    // The same token is valid as a cookie.
    await api().post('/api/v2/auth/refresh').set('Cookie', `refresh_token=${bodyToken}`).send({}).expect(200);
  });

  it('refuses cookie-authenticated calls from origins that are not allowed (CSRF)', async () => {
    const agent = browser();
    await signUpAndLogin(agent);
    const res = await agent.post('/api/v2/auth/refresh').set('Origin', 'https://evil.example').send({});
    expectError(res, 403, 'ORIGIN_NOT_ALLOWED');
    const logout = await agent.post('/api/v2/auth/logout').set('Origin', 'https://evil.example').send({});
    expectError(logout, 403, 'ORIGIN_NOT_ALLOWED');
  });

  it('clears a dead cookie so the browser stops sending it', async () => {
    const res = await api()
      .post('/api/v2/auth/refresh')
      .set('Cookie', 'refresh_token=66f2a1c4e4b0a1b2c3d4e5f6.0.not-a-real-signature')
      .send({});
    expectError(res, 401, 'REFRESH_TOKEN_INVALID');
    expect(cookieFrom(res)).toMatch(/Expires=Thu, 01 Jan 1970/);
  });

  it('logout works with only the cookie (access token expired) and clears it', async () => {
    const agent = browser();
    const { res: loginRes, accessToken } = await signUpAndLogin(agent);
    const originalCookie = cookieFrom(loginRes).split(';')[0];

    const res = await agent.post('/api/v2/auth/logout').set('Origin', FRONTEND).send({}).expect(200);
    expect(cookieFrom(res)).toMatch(/Expires=Thu, 01 Jan 1970/);
    expectError(await api().get('/api/v2/users/me').set(bearer(accessToken)), 401, 'SESSION_REVOKED');
    // Re-sending the old cookie proves the session itself is revoked (not just the cookie gone).
    expectError(
      await api().post('/api/v2/auth/refresh').set('Cookie', originalCookie).send({}),
      401,
      'REFRESH_TOKEN_INVALID',
    );
  });

  it('logout revokes both the access-token session and a different cookie session', async () => {
    const agentA = browser();
    const { accessToken } = await signUpAndLogin(agentA);
    const agentB = browser();
    const { res: loginB, accessToken: accessB } = await signUpAndLogin(agentB);
    const cookieB = cookieFrom(loginB).split(';')[0];

    await api()
      .post('/api/v2/auth/logout')
      .set(bearer(accessToken))
      .set('Cookie', cookieB)
      .send({})
      .expect(200);
    expectError(await api().get('/api/v2/users/me').set(bearer(accessToken)), 401, 'SESSION_REVOKED');
    expectError(await api().get('/api/v2/users/me').set(bearer(accessB)), 401, 'SESSION_REVOKED');
  });

  it('logging in again from the same browser ends the session of the old cookie', async () => {
    const agent = browser();
    const { credentials, accessToken } = await signUpAndLogin(agent);
    await agent
      .post('/api/v2/auth/login')
      .send({ email: credentials.email, password: credentials.password })
      .expect(200);
    expectError(await api().get('/api/v2/users/me').set(bearer(accessToken)), 401, 'SESSION_REVOKED');
  });

  it('parallel refreshes with the same cookie all succeed with the same new cookie', async () => {
    const agent = browser();
    const { res: loginRes } = await signUpAndLogin(agent);
    const cookie = cookieFrom(loginRes).split(';')[0];
    const results = await Promise.all(
      Array.from({ length: 3 }, () =>
        api().post('/api/v2/auth/refresh').set('Origin', FRONTEND).set('Cookie', cookie).send({}),
      ),
    );
    expect(results.map((r) => r.status)).toEqual([200, 200, 200]);
    expect(new Set(results.map((r) => cookieFrom(r).split(';')[0])).size).toBe(1);
  });

  it('refuses a request carrying two refresh cookies instead of guessing', async () => {
    const agent = browser();
    const { res: loginRes } = await signUpAndLogin(agent);
    const cookie = cookieFrom(loginRes).split(';')[0];
    const res = await api()
      .post('/api/v2/auth/refresh')
      .set('Cookie', `refresh_token=66f2a1c4e4b0a1b2c3d4e5f6.0.planted; ${cookie}`)
      .send({});
    expectError(res, 401, 'REFRESH_TOKEN_INVALID');
    expect(res.body.message).toMatch(/Conflicting/);
  });

  it('logout is idempotent and needs no credentials', async () => {
    await api().post('/api/v2/auth/logout').send({}).expect(200);
    await api().post('/api/v2/auth/logout').set(bearer('expired.or.garbage')).send({}).expect(200);
  });

  it('logout-all clears the cookie too', async () => {
    const agent = browser();
    const { accessToken } = await signUpAndLogin(agent);
    const res = await agent.post('/api/v2/auth/logout-all').set(bearer(accessToken)).expect(200);
    expect(cookieFrom(res)).toMatch(/Expires=Thu, 01 Jan 1970/);
  });

  it('legacy v1 login does not hand out a refresh token nothing would accept', async () => {
    const credentials = await registerUser();
    await confirmUser(credentials.email);
    const res = await api()
      .post('/auth/login')
      .send({ email: credentials.email, password: PASSWORD })
      .expect(200);
    expect(res.body.token).toBeTruthy();
    expect(res.body).not.toHaveProperty('refreshToken');
  });
});

describe('web frontend: wildcard and untrusted origins never get the cookie', () => {
  const evil = 'https://evil.example';
  let cookie;
  beforeAll(() => {
    config.web.refreshTransport = 'cookie';
  });
  afterAll(() => {
    config.web.refreshTransport = 'both';
  });
  afterEach(() => {
    const i = config.corsOrigins.indexOf('*');
    if (i !== -1) config.corsOrigins.splice(i, 1);
  });

  const loginCookie = async () => {
    const { res } = await signUpAndLogin(browser());
    return cookieFrom(res).split(';')[0];
  };

  it('CORS_ORIGINS=* gives only non-credentialed CORS and does not pass the CSRF check', async () => {
    config.corsOrigins.push('*');
    cookie = await loginCookie();
    const res = await api().post('/api/v2/auth/refresh').set('Origin', evil).set('Cookie', cookie).send({});
    expectError(res, 403, 'ORIGIN_NOT_ALLOWED');
    const health = await api().get('/health').set('Origin', evil);
    expect(health.headers['access-control-allow-origin']).toBe('*');
    expect(health.headers['access-control-allow-credentials']).toBeUndefined();
  });

  it('Origin: null is never trusted or echoed', async () => {
    config.corsOrigins.push('*');
    cookie = await loginCookie();
    expectError(
      await api().post('/api/v2/auth/refresh').set('Origin', 'null').set('Cookie', cookie).send({}),
      403,
      'ORIGIN_NOT_ALLOWED',
    );
    const health = await api().get('/health').set('Origin', 'null');
    expect(health.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('the API origin itself (PUBLIC_BASE_URL) is trusted even behind a proxy that rewrites Host', async () => {
    cookie = await loginCookie();
    await api()
      .post('/api/v2/auth/refresh')
      .set('Origin', 'http://localhost:3000')
      .set('Host', 'internal-host:8080')
      .set('Cookie', cookie)
      .send({})
      .expect(200);
  });
});

describe('web frontend: REFRESH_TOKEN_TRANSPORT=both decides per request', () => {
  beforeAll(() => {
    config.web.refreshTransport = 'both';
    config.corsOrigins.push(FRONTEND);
  });
  afterAll(() => {
    config.corsOrigins.splice(config.corsOrigins.indexOf(FRONTEND), 1);
  });

  it('a browser (Origin header) gets only the cookie, never the token in JSON', async () => {
    const credentials = await registerUser();
    await confirmUser(credentials.email);
    const agent = browser();
    const res = await agent
      .post('/api/v2/auth/login')
      .set('Origin', FRONTEND)
      .send({ email: credentials.email, password: PASSWORD })
      .expect(200);
    expect(cookieFrom(res)).toBeTruthy();
    expect(res.body.data.tokens).not.toHaveProperty('refreshToken');
    const refreshed = await agent.post('/api/v2/auth/refresh').set('Origin', FRONTEND).send({}).expect(200);
    expect(refreshed.body.data.tokens).not.toHaveProperty('refreshToken');
  });

  it('a native app (no Origin) gets the token in JSON and no cookie', async () => {
    const credentials = await registerUser();
    await confirmUser(credentials.email);
    const res = await api()
      .post('/api/v2/auth/login')
      .send({ email: credentials.email, password: PASSWORD })
      .expect(200);
    expect(cookieFrom(res)).toBeUndefined();
    const refreshed = await api()
      .post('/api/v2/auth/refresh')
      .send({ refreshToken: res.body.data.tokens.refreshToken })
      .expect(200);
    expect(refreshed.body.data.tokens.refreshToken).toBeTruthy();
    expect(cookieFrom(refreshed)).toBeUndefined();
  });
});

describe('web frontend: email links open the frontend', () => {
  beforeAll(() => {
    config.web.frontendUrl = FRONTEND;
  });
  afterAll(() => {
    config.web.frontendUrl = undefined;
  });
  afterEach(() => {
    config.web.refreshTransport = 'both';
  });

  const tokenFromFrontendLink = (mail, page) => {
    const match = mail?.text?.match(new RegExp(`${FRONTEND}/${page}#token=([A-Za-z0-9_-]+)`));
    return match?.[1];
  };

  it('activation: the email links to the app, which POSTs the token', async () => {
    const email = uniqueEmail('web');
    const mail = await nextEmail(email, () =>
      api()
        .post('/api/v2/auth/register')
        .send({
          userName: 'Web User',
          email,
          password: PASSWORD,
          confirmPassword: PASSWORD,
          acceptedDisclaimer: true,
        })
        .expect(201),
    );
    const token = tokenFromFrontendLink(mail, 'confirm-email');
    expect(token).toBeTruthy();
    expect(mail.text).not.toContain('/api/v2/');

    const res = await api().post('/api/v2/auth/confirm-email').send({ token }).expect(200);
    expect(res.body.data.user.isConfirmed).toBe(true);
    expectError(
      await api().post('/api/v2/auth/confirm-email').send({ token }),
      400,
      'INVALID_OR_EXPIRED_LINK',
    );
  });

  it('email change: the email links to the app, which POSTs the token', async () => {
    const credentials = await registerUser();
    const activation = await nextEmail(credentials.email, () =>
      api().post('/api/v2/auth/resend-activation').send({ email: credentials.email }).expect(200),
    );
    await api()
      .post('/api/v2/auth/confirm-email')
      .send({ token: tokenFromFrontendLink(activation, 'confirm-email') })
      .expect(200);
    const login = await api()
      .post('/api/v2/auth/login')
      .send({ email: credentials.email, password: PASSWORD })
      .expect(200);

    const newEmail = uniqueEmail('web-new');
    const mail = await nextEmail(newEmail, () =>
      api()
        .post('/api/v2/users/me/email-change')
        .set(bearer(login.body.data.tokens.accessToken))
        .send({ email: newEmail, currentPassword: PASSWORD })
        .expect(202),
    );
    const token = tokenFromFrontendLink(mail, 'confirm-email-change');
    expect(token).toBeTruthy();
    const res = await api().post('/api/v2/auth/confirm-email-change').send({ token }).expect(200);
    expect(res.body.data.user.email).toBe(newEmail);
  });

  it('validates the POSTed token', async () => {
    expectError(await api().post('/api/v2/auth/confirm-email').send({}), 400, 'VALIDATION_ERROR');
    expectError(
      await api()
        .post('/api/v2/auth/confirm-email')
        .send({ token: 'x'.repeat(43) }),
      400,
      'INVALID_OR_EXPIRED_LINK',
    );
  });
});
