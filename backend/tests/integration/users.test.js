import mongoose from 'mongoose';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../src/common/services/media-storage.js', () => ({
  uploadAvatar: vi.fn(async (buffer, userId) => ({
    url: `https://cdn.example.com/avatars/${userId}.jpg`,
    id: `anemia-app/avatars/${userId}`,
  })),
  deleteAsset: vi.fn(async () => undefined),
}));

import { deleteAsset, uploadAvatar } from '../../src/common/services/media-storage.js';
import {
  api,
  bearer,
  createLoggedInUser,
  expectError,
  jpegBuffer,
  lastEmailTo,
  linkTokenFrom,
  login,
  nextEmail,
  PASSWORD,
  pngBuffer,
  uniqueEmail,
  useTestDatabase,
} from '../helpers.js';
import { User } from '../../src/modules/users/user.model.js';
import { Scan } from '../../src/modules/scans/scan.model.js';
import { Session } from '../../src/modules/auth/session.model.js';

useTestDatabase();

beforeEach(() => {
  vi.clearAllMocks();
});

const fullProfile = {
  category: 'Adult males',
  weight: 72.5,
  height: 178,
  vegetarian: 'no',
  b12: 'normal',
  illnesses: 'none',
  period: 'n/a',
  medications: 'iron supplements',
};

describe('profile', () => {
  it('returns the current user without secrets', async () => {
    const { auth, credentials } = await createLoggedInUser();
    const res = await api().get('/api/v2/users/me').set(auth).expect(200);
    expect(res.body.data.user.email).toBe(credentials.email);
    expect(JSON.stringify(res.body)).not.toMatch(/password|TokenHash|passwordReset/);
  });

  it('updates the user name', async () => {
    const { auth } = await createLoggedInUser();
    const res = await api().patch('/api/v2/users/me').set(auth).send({ userName: 'New Name' }).expect(200);
    expect(res.body.data.user.userName).toBe('New Name');
  });

  it('rejects unknown fields (no mass assignment of role, email, etc.)', async () => {
    const { auth, user } = await createLoggedInUser();
    const res = await api().patch('/api/v2/users/me').set(auth).send({ userName: 'Ok Name', role: 'admin' });
    expectError(res, 400, 'VALIDATION_ERROR');
    expect((await User.findById(user.id)).role).toBe('user');
  });

  it('exposes the health categories publicly', async () => {
    const res = await api().get('/api/v2/users/health-options').expect(200);
    expect(res.body.data.categories.map((c) => c.value)).toContain('Adult female p');
  });
});

describe('health profile', () => {
  it('PUT saves the full profile and marks it complete', async () => {
    const { auth } = await createLoggedInUser();
    const res = await api().put('/api/v2/users/me/health-profile').set(auth).send(fullProfile).expect(200);
    expect(res.body.data.user.healthProfile).toEqual(fullProfile);
    expect(res.body.data.user.healthProfileComplete).toBe(true);
  });

  it('PUT requires every field v1 required', async () => {
    const { auth } = await createLoggedInUser();
    const res = await api().put('/api/v2/users/me/health-profile').set(auth).send({ weight: 70 });
    expectError(res, 400, 'VALIDATION_ERROR');
    expect(res.body.error.details.length).toBeGreaterThanOrEqual(6);
  });

  it('PUT clears optional fields that are omitted', async () => {
    const { auth } = await createLoggedInUser();
    await api().put('/api/v2/users/me/health-profile').set(auth).send(fullProfile).expect(200);
    const { medications, ...withoutMedications } = fullProfile;
    expect(medications).toBeTruthy();
    const res = await api()
      .put('/api/v2/users/me/health-profile')
      .set(auth)
      .send(withoutMedications)
      .expect(200);
    expect(res.body.data.user.healthProfile.medications).toBeNull();
  });

  it('PATCH changes only what is sent and null clears a field', async () => {
    const { auth } = await createLoggedInUser();
    await api().put('/api/v2/users/me/health-profile').set(auth).send(fullProfile).expect(200);
    const res = await api()
      .patch('/api/v2/users/me/health-profile')
      .set(auth)
      .send({ weight: 80, medications: null })
      .expect(200);
    expect(res.body.data.user.healthProfile).toMatchObject({ weight: 80, height: 178, medications: null });
  });

  it('returns 400 (not 500) for an invalid category or impossible numbers', async () => {
    const { auth } = await createLoggedInUser();
    expectError(
      await api().patch('/api/v2/users/me/health-profile').set(auth).send({ category: 'athlete' }),
      400,
    );
    expectError(await api().patch('/api/v2/users/me/health-profile').set(auth).send({ weight: -5 }), 400);
    expectError(await api().patch('/api/v2/users/me/health-profile').set(auth).send({}), 400);
  });
});

describe('change password', () => {
  it('requires the current password', async () => {
    const { auth } = await createLoggedInUser();
    const res = await api()
      .patch('/api/v2/users/me/password')
      .set(auth)
      .send({ currentPassword: 'Wrong1234', password: 'Another1pass', confirmPassword: 'Another1pass' });
    expectError(res, 400, 'WRONG_PASSWORD');
  });

  it('changes it, keeps this device signed in and signs out the others', async () => {
    const me = await createLoggedInUser();
    const otherDevice = await login(me.credentials.email);

    let res;
    const notice = await nextEmail(me.credentials.email, async () => {
      res = await api()
        .patch('/api/v2/users/me/password')
        .set(me.auth)
        .send({ currentPassword: PASSWORD, password: 'Another1pass', confirmPassword: 'Another1pass' })
        .expect(200);
    });
    expect(res.body.data.signedOutSessions).toBe(1);
    expect(notice.subject).toMatch(/password was changed/i);

    await api().get('/api/v2/users/me').set(me.auth).expect(200);
    expectError(
      await api().get('/api/v2/users/me').set(bearer(otherDevice.tokens.accessToken)),
      401,
      'SESSION_REVOKED',
    );
    await login(me.credentials.email, 'Another1pass');
  });

  it('cancels a pending email change', async () => {
    const { auth } = await createLoggedInUser();
    const newEmail = uniqueEmail('pending');
    const mail = await nextEmail(newEmail, () =>
      api()
        .post('/api/v2/users/me/email-change')
        .set(auth)
        .send({ email: newEmail, currentPassword: PASSWORD })
        .expect(202),
    );
    await api()
      .patch('/api/v2/users/me/password')
      .set(auth)
      .send({ currentPassword: PASSWORD, password: 'Another1pass', confirmPassword: 'Another1pass' })
      .expect(200);
    const token = linkTokenFrom(mail, 'confirm-email-change');
    expectError(
      await api().get(`/api/v2/auth/confirm-email-change/${token}`),
      400,
      'INVALID_OR_EXPIRED_LINK',
    );
  });
});

describe('change email', () => {
  it('keeps the old email until the new address is confirmed, then signs out every device', async () => {
    const { auth, credentials } = await createLoggedInUser();
    const newEmail = uniqueEmail('new');

    let res;
    const mail = await nextEmail(newEmail, async () => {
      res = await api()
        .post('/api/v2/users/me/email-change')
        .set(auth)
        .send({ email: newEmail, currentPassword: PASSWORD })
        .expect(202);
    });
    expect(res.body.data.user).toMatchObject({ email: credentials.email, pendingEmail: newEmail });
    await login(credentials.email); // old address still works until confirmation

    const token = linkTokenFrom(mail, 'confirm-email-change');
    const notice = await nextEmail(credentials.email, () =>
      api().get(`/api/v2/auth/confirm-email-change/${token}`).expect(200),
    );
    expect(notice.subject).toMatch(/email was changed/i);

    expectError(await api().get('/api/v2/users/me').set(auth), 401, 'SESSION_REVOKED');
    const relogin = await login(newEmail);
    expect(relogin.user).toMatchObject({ email: newEmail, pendingEmail: null });
    await api().post('/api/v2/auth/login').send({ email: credentials.email, password: PASSWORD }).expect(401);
  });

  it('refuses an email that belongs to another account', async () => {
    const alice = await createLoggedInUser();
    const bob = await createLoggedInUser();
    const res = await api()
      .post('/api/v2/users/me/email-change')
      .set(alice.auth)
      .send({ email: bob.credentials.email, currentPassword: PASSWORD });
    expectError(res, 409, 'EMAIL_IN_USE');
  });

  it('requires the current password and can be cancelled', async () => {
    const { auth } = await createLoggedInUser();
    expectError(
      await api()
        .post('/api/v2/users/me/email-change')
        .set(auth)
        .send({ email: uniqueEmail(), currentPassword: 'bad' }),
      400,
      'WRONG_PASSWORD',
    );
    await api()
      .post('/api/v2/users/me/email-change')
      .set(auth)
      .send({ email: uniqueEmail(), currentPassword: PASSWORD })
      .expect(202);
    const res = await api().delete('/api/v2/users/me/email-change').set(auth).expect(200);
    expect(res.body.data.user.pendingEmail).toBeNull();
  });

  it('rejects expired email-change links', async () => {
    const { auth, user } = await createLoggedInUser();
    const newEmail = uniqueEmail('late');
    await api()
      .post('/api/v2/users/me/email-change')
      .set(auth)
      .send({ email: newEmail, currentPassword: PASSWORD })
      .expect(202);
    await User.updateOne({ _id: user.id }, { $set: { emailChangeExpiresAt: new Date(Date.now() - 1000) } });
    const token = linkTokenFrom(lastEmailTo(newEmail), 'confirm-email-change');
    expect(token).toBeTruthy();
    expectError(
      await api().get(`/api/v2/auth/confirm-email-change/${token}`),
      400,
      'INVALID_OR_EXPIRED_LINK',
    );
  });
});

describe('avatar', () => {
  it('uploads to a per-user id and returns the new url', async () => {
    const { auth, user } = await createLoggedInUser();
    const res = await api()
      .put('/api/v2/users/me/avatar')
      .set(auth)
      .attach('image', jpegBuffer(), { filename: 'me.jpg', contentType: 'image/jpeg' })
      .expect(200);
    expect(res.body.data.user.avatarUrl).toContain(user.id);
    expect(uploadAvatar).toHaveBeenCalledWith(expect.any(Buffer), expect.anything());
    expect(String(uploadAvatar.mock.calls[0][1])).toBe(user.id);
  });

  it('rejects missing files, wrong types and disguised files', async () => {
    const { auth } = await createLoggedInUser();
    expectError(await api().put('/api/v2/users/me/avatar').set(auth), 400, 'IMAGE_REQUIRED');
    expectError(
      await api()
        .put('/api/v2/users/me/avatar')
        .set(auth)
        .attach('image', Buffer.from('GIF89a'), { filename: 'a.gif', contentType: 'image/gif' }),
      400,
      'INVALID_IMAGE',
    );
    expectError(
      await api()
        .put('/api/v2/users/me/avatar')
        .set(auth)
        .attach('image', Buffer.from('<html>not an image</html>'), {
          filename: 'x.png',
          contentType: 'image/png',
        }),
      400,
      'INVALID_IMAGE',
    );
    expect(uploadAvatar).not.toHaveBeenCalled();
  });

  it('accepts a real image declared as application/octet-stream', async () => {
    const { auth } = await createLoggedInUser();
    await api()
      .put('/api/v2/users/me/avatar')
      .set(auth)
      .attach('image', pngBuffer(), { filename: 'photo', contentType: 'application/octet-stream' })
      .expect(200);
  });

  it('answers 400 (not 500) to a malformed multipart body', async () => {
    const { auth } = await createLoggedInUser();
    const res = await api()
      .put('/api/v2/users/me/avatar')
      .set(auth)
      .set('Content-Type', 'multipart/form-data')
      .send('not really multipart');
    expectError(res, 400, 'INVALID_MULTIPART');
  });

  it('rejects files over the size limit with 413', async () => {
    const { auth } = await createLoggedInUser();
    const big = Buffer.concat([pngBuffer(), Buffer.alloc(6 * 1024 * 1024)]);
    const res = await api()
      .put('/api/v2/users/me/avatar')
      .set(auth)
      .attach('image', big, { filename: 'big.png', contentType: 'image/png' });
    expectError(res, 413, 'FILE_TOO_LARGE');
  });

  it('removes the avatar and its stored asset', async () => {
    const { auth } = await createLoggedInUser();
    await api()
      .put('/api/v2/users/me/avatar')
      .set(auth)
      .attach('image', pngBuffer(), { filename: 'a.png', contentType: 'image/png' })
      .expect(200);
    const res = await api().delete('/api/v2/users/me/avatar').set(auth).expect(200);
    expect(res.body.data.user.avatarUrl).toBeNull();
    expect(deleteAsset).toHaveBeenCalledTimes(1);
  });
});

describe('delete account', () => {
  it('requires the password and removes the user, sessions and scans', async () => {
    const { auth, user, credentials } = await createLoggedInUser();
    await Scan.create({ user: user.id, result: 'non_anemia', isAnemic: false });

    expectError(
      await api().delete('/api/v2/users/me').set(auth).send({ password: 'wrong' }),
      400,
      'WRONG_PASSWORD',
    );
    await api().delete('/api/v2/users/me').set(auth).send({ password: PASSWORD }).expect(200);

    expect(await User.countDocuments({ _id: user.id })).toBe(0);
    expect(await Scan.countDocuments({ user: user.id })).toBe(0);
    expect(await Session.countDocuments({ user: user.id })).toBe(0);
    expectError(await api().get('/api/v2/users/me').set(auth), 401);
    expectError(
      await api().post('/api/v2/auth/login').send({ email: credentials.email, password: PASSWORD }),
      401,
    );
  });
});

describe('records written by v1 with values outside the v2 rules', () => {
  const corruptLegacyFields = (userId) =>
    User.collection.updateOne(
      { _id: new mongoose.Types.ObjectId(userId) },
      { $set: { height: 1.75, illnesses: 'x'.repeat(1500), category: 'athlete' } },
    );

  it('never block login, password reset or unrelated profile updates', async () => {
    const { user, credentials } = await createLoggedInUser();
    await corruptLegacyFields(user.id);

    const { tokens } = await login(credentials.email);
    const auth = bearer(tokens.accessToken);
    await api().patch('/api/v2/users/me').set(auth).send({ userName: 'Still Works' }).expect(200);
    await api().patch('/api/v2/users/me/health-profile').set(auth).send({ weight: 70 }).expect(200);

    const mail = await nextEmail(credentials.email, () =>
      api().post('/api/v2/auth/forgot-password').send({ email: credentials.email }).expect(200),
    );
    expect(mail).toBeDefined();
  });

  it('do not leak stored values in validation errors', async () => {
    const { user } = await createLoggedInUser();
    await corruptLegacyFields(user.id);
    const doc = await User.findById(user.id);
    doc.height = 1.8; // modified and still invalid → validation error for this path
    const { normalizeError } = await import('../../src/common/middleware/error-handler.js');
    const err = normalizeError(await doc.save({ validateModifiedOnly: true }).catch((e) => e));
    expect(err.statusCode).toBe(400);
    expect(err.details).toEqual([{ field: 'height', message: 'height is invalid (min)' }]);
  });
});
