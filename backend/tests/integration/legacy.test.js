import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../src/modules/scans/roboflow.client.js', () => ({
  detectConjunctiva: vi.fn(async () => ({ predictions: [{ confidence: 0.9 }] })),
  classifyAnemia: vi.fn(async () => ({
    predictions: { anemia: { confidence: 0.2 }, non_anemia: { confidence: 0.8 } },
    predicted_classes: ['non_anemia'],
  })),
  modelIds: () => ({ eye: 'eye/1', anemia: 'anemia/1' }),
}));
vi.mock('../../src/common/services/media-storage.js', () => ({
  uploadAvatar: vi.fn(async (buffer, userId) => ({
    url: `https://cdn.example.com/${userId}.jpg`,
    id: `x/${userId}`,
  })),
  deleteAsset: vi.fn(async () => undefined),
}));

import {
  api,
  codeFrom,
  createLoggedInUser,
  expectError,
  jpegBuffer,
  lastEmailTo,
  linkTokenFrom,
  nextEmail,
  PASSWORD,
  uniqueEmail,
  useTestDatabase,
} from '../helpers.js';
import { Scan } from '../../src/modules/scans/scan.model.js';
import { User } from '../../src/modules/users/user.model.js';
import { sha256 } from '../../src/common/utils/crypto.js';

useTestDatabase();

/** v1 clients send `token: <BEARER_TOKEN prefix><jwt>`. */
const legacyHeader = (accessToken) => ({ token: `Legacy__${accessToken}` });

beforeEach(() => vi.clearAllMocks());

describe('legacy /auth routes', () => {
  it('register → confirmEmail → login keep the v1 response shapes', async () => {
    const email = uniqueEmail('legacy');
    const reg = await api()
      .post('/auth/register')
      .send({ userName: 'OldClient', email, password: PASSWORD, confirmPassword: PASSWORD })
      .expect(200);
    expect(reg.body).toMatchObject({ success: true, message: 'activate your account' });
    expect(reg.body.user).toMatchObject({ email, userName: 'OldClient', isConfirmed: false });
    expect(reg.body.user._id).toMatch(/^[a-f0-9]{24}$/);
    expect(reg.body.user.profileImage.url).toMatch(/^https:\/\//);
    expect(reg.headers.deprecation).toBe('true');
    expect(JSON.stringify(reg.body)).not.toMatch(/password|activation(Code|TokenHash)/i);

    const token = linkTokenFrom(lastEmailTo(email), 'confirm-email');
    const confirm = await api().get(`/auth/confirmEmail/${token}`).expect(200);
    expect(confirm.body.success).toBe(true);

    const login = await api().post('/auth/login').send({ email, password: PASSWORD }).expect(200);
    expect(login.body).toMatchObject({ success: true });
    expect(login.body.token).toBeTruthy();
    expect(login.body.refreshToken).toBeTruthy();

    const me = await api().get('/api/v2/users/me').set(legacyHeader(login.body.token)).expect(200);
    expect(me.body.data.user.email).toBe(email);
  });

  it('activation codes created by v1 still work after the migration hashed them', async () => {
    const { credentials } = await createLoggedInUser();
    const v1Code = 'a'.repeat(128);
    await User.updateOne(
      { email: credentials.email },
      {
        $set: { isConfirmed: false, activationTokenHash: sha256(v1Code) },
        $unset: { activationExpiresAt: 1 },
      },
    );
    await api().get(`/auth/confirmEmail/${v1Code}`).expect(200);
  });

  it('forgetPassword + resetPassword with forgetCode', async () => {
    const { credentials } = await createLoggedInUser();
    const mail = await nextEmail(credentials.email, () =>
      api().patch('/auth/forgetPassword').send({ email: credentials.email }).expect(200),
    );
    const code = codeFrom(mail);
    expect(code).toMatch(/^\d{6}$/);
    const res = await api()
      .patch('/auth/resetPassword')
      .send({
        email: credentials.email,
        forgetCode: code,
        password: 'Legacy9new',
        confirmPassword: 'Legacy9new',
      })
      .expect(200);
    expect(res.body).toEqual({ success: true, message: 'Try To Login!' });
  });

  it('GET /auth no longer lists every user', async () => {
    await createLoggedInUser();
    const res = await api().get('/auth');
    expectError(res, 410, 'GONE');
    expect(JSON.stringify(res.body)).not.toContain('@example.com');
  });
});

describe('legacy /userChanges and /userInfo', () => {
  it('changeWeight etc. update one field and return the sanitized user in `message`', async () => {
    const { tokens } = await createLoggedInUser();
    const res = await api()
      .patch('/userChanges/changeWeight')
      .set(legacyHeader(tokens.accessToken))
      .send({ weight: 64 })
      .expect(200);
    expect(res.body.success).toBe(true);
    expect(res.body.message).toMatchObject({ weight: 64, email: expect.any(String) });
    expect(res.body.message._id).toBeTruthy();
    expect(JSON.stringify(res.body)).not.toMatch(/password/);

    const cat = await api()
      .patch('/userChanges/changeCategory')
      .set(legacyHeader(tokens.accessToken))
      .send({ category: 'bad' });
    expectError(cat, 400, 'VALIDATION_ERROR');
  });

  it('changeName takes { name }', async () => {
    const { tokens } = await createLoggedInUser();
    const res = await api()
      .patch('/userChanges/changeName')
      .set(legacyHeader(tokens.accessToken))
      .send({ name: 'Renamed' })
      .expect(200);
    expect(res.body.message.userName).toBe('Renamed');
  });

  it('changePassword requires currentPassword and returns the v1 user shape', async () => {
    const { tokens } = await createLoggedInUser();
    const ok = await api()
      .patch('/userChanges/changePassword')
      .set(legacyHeader(tokens.accessToken))
      .send({ currentPassword: PASSWORD, password: 'Another1pass', confirmPassword: 'Another1pass' })
      .expect(200);
    expect(ok.body.message._id).toBeTruthy();
    expect(JSON.stringify(ok.body)).not.toMatch(/password"/);
  });

  it('changePassword without currentPassword is rejected', async () => {
    const { tokens } = await createLoggedInUser();
    const res = await api()
      .patch('/userChanges/changePassword')
      .set(legacyHeader(tokens.accessToken))
      .send({ password: 'Another1pass', confirmPassword: 'Another1pass' });
    expectError(res, 400, 'VALIDATION_ERROR');
  });

  it('POST /userInfo saves the profile with the v1 shape and status', async () => {
    const { tokens } = await createLoggedInUser();
    const res = await api()
      .post('/userInfo')
      .set(legacyHeader(tokens.accessToken))
      .send({
        weight: 60,
        height: 165,
        vegetarian: 'yes',
        b12: 'low',
        illnesses: 'none',
        period: 'regular',
        category: 'Adult female not p',
      })
      .expect(201);
    expect(res.body).toMatchObject({ success: true, message: 'create data successfully' });
    expect(res.body.result).toMatchObject({ weight: 60, height: 165, category: 'Adult female not p' });
  });

  it('profileImage accepts the v1 field name', async () => {
    const { tokens } = await createLoggedInUser();
    const res = await api()
      .patch('/userChanges/profileImage')
      .set(legacyHeader(tokens.accessToken))
      .attach('changeProfileImage', jpegBuffer(), { filename: 'me.jpg', contentType: 'image/jpeg' })
      .expect(200);
    expect(res.body.user.profileImage.url).toMatch(/^https:\/\/cdn\.example\.com\//);
  });
});

describe('legacy /model', () => {
  it('works anonymously with the v1 response shape and stores nothing', async () => {
    const res = await api()
      .post('/model')
      .attach('image', jpegBuffer(), { filename: 'eye.jpg', contentType: 'image/jpeg' })
      .expect(200);
    expect(res.body).toMatchObject({ status: 'success', message: 'non-anemia detected', result: false });
    expect(res.body.metadata.predicted_classes).toEqual(['non_anemia']);
    expect(await Scan.countDocuments({})).toBe(0);
  });

  it('saves to history when a token is sent', async () => {
    const { tokens, user } = await createLoggedInUser();
    await api()
      .post('/model')
      .set(legacyHeader(tokens.accessToken))
      .attach('image', jpegBuffer(), { filename: 'eye.jpg', contentType: 'image/jpeg' })
      .expect(200);
    expect(await Scan.countDocuments({ user: user.id })).toBe(1);
  });

  it('does not keep the result for accounts that have not accepted the current disclaimer', async () => {
    const { tokens, user } = await createLoggedInUser();
    await User.updateOne({ _id: user.id }, { $unset: { consent: 1 } });
    const res = await api()
      .post('/model')
      .set(legacyHeader(tokens.accessToken))
      .attach('image', jpegBuffer(), { filename: 'eye.jpg', contentType: 'image/jpeg' })
      .expect(200);
    expect(res.body).toMatchObject({ status: 'success', result: false });
    expect(await Scan.countDocuments({ user: user.id })).toBe(0);
  });

  it('treats an expired token as anonymous, as v1 clients cannot refresh', async () => {
    const jwt = (await import('jsonwebtoken')).default;
    const { tokens } = await createLoggedInUser();
    const { sub, sid, role } = jwt.decode(tokens.accessToken);
    const expired = jwt.sign({ sid, role }, process.env.JWT_ACCESS_SECRET, {
      subject: sub,
      expiresIn: -10,
      issuer: 'anemia-detection-api',
      audience: 'anemia-detection-app',
    });
    await api()
      .post('/model')
      .set(legacyHeader(expired))
      .attach('image', jpegBuffer(), { filename: 'eye.jpg', contentType: 'image/jpeg' })
      .expect(200);
    expect(await Scan.countDocuments({})).toBe(0);
  });

  it('accepts real images sent as application/octet-stream (default of many mobile clients)', async () => {
    await api()
      .post('/model')
      .attach('image', jpegBuffer(), { filename: 'eye', contentType: 'application/octet-stream' })
      .expect(200);
  });

  it('returns 400 instead of crashing when no file is sent (v1 returned a 500 TypeError)', async () => {
    expectError(await api().post('/model'), 400, 'IMAGE_REQUIRED');
  });
});
