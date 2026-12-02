import { describe, expect, it } from 'vitest';
import {
  api,
  bearer,
  codeFrom,
  confirmUser,
  createLoggedInUser,
  expectError,
  lastEmailTo,
  linkTokenFrom,
  login,
  nextEmail,
  PASSWORD,
  registerUser,
  uniqueEmail,
  useTestDatabase,
} from '../helpers.js';
import { User } from '../../src/modules/users/user.model.js';
import { Session } from '../../src/modules/auth/session.model.js';

useTestDatabase();

describe('registration and email confirmation', () => {
  it('creates an unconfirmed account, emails a link and never returns secrets', async () => {
    const email = uniqueEmail();
    const res = await api().post('/api/v2/auth/register').send({
      userName: 'محمد حاتم',
      email,
      password: PASSWORD,
      confirmPassword: PASSWORD,
      acceptedDisclaimer: true,
    });

    expect(res.status).toBe(201);
    expect(res.body.data.user).toMatchObject({ email, userName: 'محمد حاتم', isConfirmed: false });
    expect(res.body.data.activationEmailSent).toBe(true);
    const raw = JSON.stringify(res.body);
    expect(raw).not.toMatch(/password|activation(Code|TokenHash)/i);

    const stored = await User.findOne({ email }).select('+password +activationTokenHash');
    expect(stored.password).not.toBe(PASSWORD);
    expect(stored.activationTokenHash).toMatch(/^[a-f0-9]{64}$/);
    expect(linkTokenFrom(lastEmailTo(email), 'confirm-email')).toBeTruthy();
  });

  it('validates input and lists every problem', async () => {
    const res = await api()
      .post('/api/v2/auth/register')
      .send({ userName: 'a', email: 'nope', password: 'short', confirmPassword: 'other' });
    expectError(res, 400, 'VALIDATION_ERROR');
    const fields = res.body.error.details.map((d) => d.field);
    expect(fields).toEqual(
      expect.arrayContaining(['body.userName', 'body.email', 'body.password', 'body.confirmPassword']),
    );
  });

  it('accepts any valid top-level domain (v1 only allowed .com and .net)', async () => {
    await registerUser({ email: `someone.${Date.now()}@university.edu.eg` });
  });

  it('rejects registering a confirmed email with 409', async () => {
    const { credentials } = await createLoggedInUser();
    const res = await api().post('/api/v2/auth/register').send(credentials);
    expectError(res, 409, 'EMAIL_IN_USE');
  });

  it('registering again for an unconfirmed email keeps its password and sends a fresh link (v1 behaviour)', async () => {
    const first = await registerUser();
    const oldToken = linkTokenFrom(lastEmailTo(first.email), 'confirm-email');

    const res = await api()
      .post('/api/v2/auth/register')
      .send({ ...first, password: 'Other1234', confirmPassword: 'Other1234' });
    expect(res.status).toBe(200);
    expect(res.body.data.user.isConfirmed).toBe(false);

    await api().get(`/api/v2/auth/confirm-email/${oldToken}`).expect(400);
    await confirmUser(first.email);
    await login(first.email, PASSWORD);
    await api().post('/api/v2/auth/login').send({ email: first.email, password: 'Other1234' }).expect(401);
  });

  it('serves an HTML page to browsers and JSON to API clients', async () => {
    const { email } = await registerUser();
    const token = linkTokenFrom(lastEmailTo(email), 'confirm-email');
    const page = await api().get(`/api/v2/auth/confirm-email/${token}`).set('Accept', 'text/html');
    expect(page.status).toBe(200);
    expect(page.headers['content-type']).toMatch(/html/);
    expect(page.text).toContain('Email confirmed');

    const again = await api().get(`/api/v2/auth/confirm-email/${token}`).set('Accept', 'text/html');
    expect(again.status).toBe(400);
    expect(again.text).toContain('Link not valid');

    const json = await api().get(`/api/v2/auth/confirm-email/${token}`);
    expectError(json, 400, 'INVALID_OR_EXPIRED_LINK');
  });

  it('rejects expired activation links', async () => {
    const { email } = await registerUser();
    const token = linkTokenFrom(lastEmailTo(email), 'confirm-email');
    await User.updateOne({ email }, { $set: { activationExpiresAt: new Date(Date.now() - 1000) } });
    expectError(await api().get(`/api/v2/auth/confirm-email/${token}`), 400, 'INVALID_OR_EXPIRED_LINK');
  });

  it('resends activation with a generic answer for known and unknown emails', async () => {
    const { email } = await registerUser();
    const oldToken = linkTokenFrom(lastEmailTo(email), 'confirm-email');
    let known;
    const mail = await nextEmail(email, async () => {
      known = await api().post('/api/v2/auth/resend-activation').send({ email });
    });
    const unknown = await api().post('/api/v2/auth/resend-activation').send({ email: uniqueEmail() });
    expect(known.status).toBe(200);
    expect(unknown.status).toBe(200);
    expect(known.body.message).toBe(unknown.body.message);

    const newToken = linkTokenFrom(mail, 'confirm-email');
    expect(newToken).toBeTruthy();
    expect(newToken).not.toBe(oldToken);
    await api().get(`/api/v2/auth/confirm-email/${oldToken}`).expect(400);
    await api().get(`/api/v2/auth/confirm-email/${newToken}`).expect(200);
  });
});

describe('login', () => {
  it('returns a user and a token pair', async () => {
    const { email } = await registerUser();
    await confirmUser(email);
    const { user, tokens } = await login(email);
    expect(user.email).toBe(email);
    expect(tokens).toMatchObject({ tokenType: 'Bearer', expiresIn: 900 });
    expect(tokens.accessToken).toBeTruthy();
    expect(tokens.refreshToken).toBeTruthy();
    expect(await Session.countDocuments({})).toBe(1);
  });

  it('gives the same answer for an unknown email and a wrong password', async () => {
    const { credentials } = await createLoggedInUser();
    const wrongPassword = await api()
      .post('/api/v2/auth/login')
      .send({ email: credentials.email, password: 'Wrong1234' });
    const unknownEmail = await api()
      .post('/api/v2/auth/login')
      .send({ email: uniqueEmail(), password: 'Wrong1234' });
    expectError(wrongPassword, 401, 'INVALID_CREDENTIALS');
    expectError(unknownEmail, 401, 'INVALID_CREDENTIALS');
    expect(wrongPassword.body.message).toBe(unknownEmail.body.message);
  });

  it('refuses unconfirmed accounts only after the password is verified', async () => {
    const { email } = await registerUser();
    expectError(
      await api().post('/api/v2/auth/login').send({ email, password: PASSWORD }),
      403,
      'ACCOUNT_NOT_CONFIRMED',
    );
    expectError(
      await api().post('/api/v2/auth/login').send({ email, password: 'Wrong1234' }),
      401,
      'INVALID_CREDENTIALS',
    );
  });

  it('rejects query operators instead of executing them', async () => {
    const res = await api()
      .post('/api/v2/auth/login')
      .send({ email: { $ne: null }, password: { $ne: null } });
    expectError(res, 400, 'VALIDATION_ERROR');
  });

  it('still accepts short legacy passwords at login', async () => {
    const { credentials } = await createLoggedInUser();
    const bcrypt = (await import('bcryptjs')).default;
    await User.updateOne({ email: credentials.email }, { $set: { password: await bcrypt.hash('abc', 4) } });
    await login(credentials.email, 'abc');
  });
});

describe('access tokens and sessions', () => {
  it('requires a token and rejects tampered ones', async () => {
    expectError(await api().get('/api/v2/users/me'), 401, 'TOKEN_MISSING');
    expectError(await api().get('/api/v2/users/me').set(bearer('not.a.jwt')), 401, 'TOKEN_INVALID');

    const { tokens } = await createLoggedInUser();
    const [header, payload] = tokens.accessToken.split('.');
    const forged = `${header}.${payload}.invalidsignature`;
    expectError(await api().get('/api/v2/users/me').set(bearer(forged)), 401, 'TOKEN_INVALID');
  });

  it('rejects tokens signed with the "none" algorithm', async () => {
    const { tokens } = await createLoggedInUser();
    const payload = tokens.accessToken.split('.')[1];
    const header = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url');
    expectError(
      await api()
        .get('/api/v2/users/me')
        .set(bearer(`${header}.${payload}.`)),
      401,
      'TOKEN_INVALID',
    );
  });

  it('rejects expired access tokens with TOKEN_EXPIRED', async () => {
    const jwt = (await import('jsonwebtoken')).default;
    const { tokens } = await createLoggedInUser();
    const { sub, sid, role } = jwt.decode(tokens.accessToken);
    const expired = jwt.sign({ sid, role }, process.env.JWT_ACCESS_SECRET, {
      subject: sub,
      expiresIn: -10,
      issuer: 'anemia-detection-api',
      audience: 'anemia-detection-app',
    });
    expectError(await api().get('/api/v2/users/me').set(bearer(expired)), 401, 'TOKEN_EXPIRED');
  });

  it('logout ends the session immediately', async () => {
    const { auth } = await createLoggedInUser();
    await api().get('/api/v2/users/me').set(auth).expect(200);
    await api().post('/api/v2/auth/logout').set(auth).expect(200);
    expectError(await api().get('/api/v2/users/me').set(auth), 401, 'SESSION_REVOKED');
  });

  it('lists sessions and lets the user revoke only their own', async () => {
    const alice = await createLoggedInUser();
    const secondDevice = await login(alice.credentials.email);
    const bob = await createLoggedInUser();

    const list = await api().get('/api/v2/auth/sessions').set(alice.auth).expect(200);
    expect(list.body.data.sessions).toHaveLength(2);
    expect(list.body.data.sessions.filter((s) => s.current)).toHaveLength(1);
    const other = list.body.data.sessions.find((s) => !s.current);

    await api().delete(`/api/v2/auth/sessions/${other.id}`).set(bob.auth).expect(404);
    await api().delete(`/api/v2/auth/sessions/${other.id}`).set(alice.auth).expect(200);
    expectError(
      await api().get('/api/v2/users/me').set(bearer(secondDevice.tokens.accessToken)),
      401,
      'SESSION_REVOKED',
    );
  });

  it('logout-all ends every session', async () => {
    const first = await createLoggedInUser();
    const second = await login(first.credentials.email);
    const res = await api().post('/api/v2/auth/logout-all').set(first.auth).expect(200);
    expect(res.body.data.revokedSessions).toBe(2);
    await api().get('/api/v2/users/me').set(bearer(second.tokens.accessToken)).expect(401);
  });
});

describe('refresh token rotation', () => {
  it('exchanges a refresh token once for a new pair', async () => {
    const { tokens } = await createLoggedInUser();
    const res = await api()
      .post('/api/v2/auth/refresh')
      .send({ refreshToken: tokens.refreshToken })
      .expect(200);
    const next = res.body.data.tokens;
    expect(next.refreshToken).not.toBe(tokens.refreshToken);
    await api().get('/api/v2/users/me').set(bearer(next.accessToken)).expect(200);
  });

  it('gives a quick second use the same new tokens (parallel requests must not log out)', async () => {
    const { tokens } = await createLoggedInUser();
    const first = await api()
      .post('/api/v2/auth/refresh')
      .send({ refreshToken: tokens.refreshToken })
      .expect(200);
    const second = await api()
      .post('/api/v2/auth/refresh')
      .send({ refreshToken: tokens.refreshToken })
      .expect(200);
    expect(second.body.data.tokens.refreshToken).toBe(first.body.data.tokens.refreshToken);
    await api().get('/api/v2/users/me').set(bearer(second.body.data.tokens.accessToken)).expect(200);
    // The shared new token still rotates normally afterwards.
    await api()
      .post('/api/v2/auth/refresh')
      .send({ refreshToken: first.body.data.tokens.refreshToken })
      .expect(200);
  });

  it('handles truly concurrent refreshes of the same token', async () => {
    const { tokens } = await createLoggedInUser();
    const results = await Promise.all(
      Array.from({ length: 4 }, () =>
        api().post('/api/v2/auth/refresh').send({ refreshToken: tokens.refreshToken }),
      ),
    );
    expect(results.map((r) => r.status)).toEqual([200, 200, 200, 200]);
    expect(new Set(results.map((r) => r.body.data.tokens.refreshToken)).size).toBe(1);
  });

  it('revokes the session when an old refresh token is replayed later', async () => {
    const { tokens } = await createLoggedInUser();
    const first = await api()
      .post('/api/v2/auth/refresh')
      .send({ refreshToken: tokens.refreshToken })
      .expect(200);
    await Session.updateMany({}, { $set: { rotatedAt: new Date(Date.now() - 5 * 60 * 1000) } });

    expectError(
      await api().post('/api/v2/auth/refresh').send({ refreshToken: tokens.refreshToken }),
      401,
      'REFRESH_TOKEN_REUSED',
    );
    expectError(
      await api().get('/api/v2/users/me').set(bearer(first.body.data.tokens.accessToken)),
      401,
      'SESSION_REVOKED',
    );
    expectError(
      await api().post('/api/v2/auth/refresh').send({ refreshToken: first.body.data.tokens.refreshToken }),
      401,
      'REFRESH_TOKEN_INVALID',
    );
  });

  it('detects replay of any older generation, not only the previous one', async () => {
    const { tokens } = await createLoggedInUser();
    const r1 = tokens.refreshToken;
    const r2 = (await api().post('/api/v2/auth/refresh').send({ refreshToken: r1 }).expect(200)).body.data
      .tokens;
    const r3 = (await api().post('/api/v2/auth/refresh').send({ refreshToken: r2.refreshToken }).expect(200))
      .body.data.tokens;

    expectError(
      await api().post('/api/v2/auth/refresh').send({ refreshToken: r1 }),
      401,
      'REFRESH_TOKEN_REUSED',
    );
    expectError(await api().get('/api/v2/users/me').set(bearer(r3.accessToken)), 401, 'SESSION_REVOKED');
  });

  it('a forged token for a real session id is rejected without revoking that session', async () => {
    const { tokens, auth } = await createLoggedInUser();
    const [sessionId] = tokens.refreshToken.split('.');
    for (const forged of [`${sessionId}.0.forgedsignature`, `${sessionId}.7.forgedsignature`]) {
      expectError(
        await api().post('/api/v2/auth/refresh').send({ refreshToken: forged }),
        401,
        'REFRESH_TOKEN_INVALID',
      );
    }
    await api().get('/api/v2/users/me').set(auth).expect(200);
    await api().post('/api/v2/auth/refresh').send({ refreshToken: tokens.refreshToken }).expect(200);
  });

  it('rejects unknown and expired refresh tokens', async () => {
    expectError(
      await api()
        .post('/api/v2/auth/refresh')
        .send({ refreshToken: 'x'.repeat(64) }),
      401,
      'REFRESH_TOKEN_INVALID',
    );
    const { tokens } = await createLoggedInUser();
    await Session.updateMany({}, { $set: { expiresAt: new Date(Date.now() - 1000) } });
    expectError(
      await api().post('/api/v2/auth/refresh').send({ refreshToken: tokens.refreshToken }),
      401,
      'REFRESH_TOKEN_INVALID',
    );
  });
});

describe('forgot / reset password', () => {
  const requestCode = async (email) => {
    const mail = await nextEmail(email, () =>
      api().post('/api/v2/auth/forgot-password').send({ email }).expect(200),
    );
    const code = codeFrom(mail);
    expect(code).toMatch(/^\d{6}$/);
    return code;
  };
  const reset = (email, code, password = 'Brand4New') =>
    api().post('/api/v2/auth/reset-password').send({ email, code, password, confirmPassword: password });

  it('answers identically for unknown emails and sends nothing', async () => {
    const unknown = uniqueEmail();
    const mail = await nextEmail(
      unknown,
      () => api().post('/api/v2/auth/forgot-password').send({ email: unknown }).expect(200),
      {
        timeoutMs: 200,
      },
    );
    expect(mail).toBeUndefined();
  });

  it('resets the password with a valid code, signs out every device and notifies the owner', async () => {
    const { credentials, auth } = await createLoggedInUser();
    const code = await requestCode(credentials.email);

    const notice = await nextEmail(credentials.email, () => reset(credentials.email, code).expect(200));
    expect(notice.subject).toMatch(/password was changed/i);

    expectError(await api().get('/api/v2/users/me').set(auth), 401, 'SESSION_REVOKED');
    await login(credentials.email, 'Brand4New');
    const stored = await User.findOne({ email: credentials.email }).select('+passwordReset');
    expect(stored.passwordReset).toBeUndefined();
  });

  it('a code issued for one account can never reset another account (v1 flaw)', async () => {
    const alice = await createLoggedInUser();
    const bob = await createLoggedInUser();
    const aliceCode = await requestCode(alice.credentials.email);
    const bobCode = await requestCode(bob.credentials.email);
    expect(aliceCode).not.toBe(bobCode);

    // Bob has an active code of his own, so only the account binding can reject this.
    expectError(await reset(bob.credentials.email, aliceCode, 'Hijack123'), 400, 'INVALID_OR_EXPIRED_CODE');
    await login(bob.credentials.email, PASSWORD);

    // And Alice's code was genuinely valid — for Alice.
    await reset(alice.credentials.email, aliceCode).expect(200);
  });

  it('locks the code after 5 wrong attempts, even if the right code comes next', async () => {
    const { credentials } = await createLoggedInUser();
    const code = await requestCode(credentials.email);
    const wrong = code === '000000' ? '111111' : '000000';
    for (let i = 0; i < 5; i += 1) await reset(credentials.email, wrong).expect(400);
    expectError(await reset(credentials.email, code), 400, 'INVALID_OR_EXPIRED_CODE');
  });

  it('issues at most 3 codes per account per hour', async () => {
    const { credentials } = await createLoggedInUser();
    for (let i = 0; i < 3; i += 1) await requestCode(credentials.email);
    const fourth = await nextEmail(
      credentials.email,
      () => api().post('/api/v2/auth/forgot-password').send({ email: credentials.email }).expect(200),
      { timeoutMs: 200 },
    );
    expect(fourth).toBeUndefined();

    await User.updateOne(
      { email: credentials.email },
      { $set: { 'resetRequests.windowStart': new Date(Date.now() - 61 * 60 * 1000) } },
    );
    await requestCode(credentials.email);
  });

  it('rejects expired codes', async () => {
    const { credentials } = await createLoggedInUser();
    const code = await requestCode(credentials.email);
    await User.updateOne(
      { email: credentials.email },
      { $set: { 'passwordReset.expiresAt': new Date(Date.now() - 1000) } },
    );
    expectError(await reset(credentials.email, code), 400, 'INVALID_OR_EXPIRED_CODE');
  });

  it('cancels a pending email change', async () => {
    const { credentials, auth } = await createLoggedInUser();
    const newEmail = uniqueEmail('pending');
    const changeMail = await nextEmail(newEmail, () =>
      api()
        .post('/api/v2/users/me/email-change')
        .set(auth)
        .send({ email: newEmail, currentPassword: PASSWORD })
        .expect(202),
    );
    const changeToken = linkTokenFrom(changeMail, 'confirm-email-change');

    const code = await requestCode(credentials.email);
    await reset(credentials.email, code).expect(200);

    expectError(
      await api().get(`/api/v2/auth/confirm-email-change/${changeToken}`),
      400,
      'INVALID_OR_EXPIRED_LINK',
    );
    const { user } = await login(credentials.email, 'Brand4New');
    expect(user.pendingEmail).toBeNull();
  });

  it('stores only a keyed hash of the code', async () => {
    const { credentials } = await createLoggedInUser();
    const code = await requestCode(credentials.email);
    const stored = await User.findOne({ email: credentials.email }).select('+passwordReset').lean();
    expect(stored.passwordReset.codeHash).toMatch(/^[a-f0-9]{64}$/);
    expect(JSON.stringify(stored)).not.toContain(code);
  });
});
