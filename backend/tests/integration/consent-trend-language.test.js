import mongoose from 'mongoose';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../src/modules/scans/roboflow.client.js', () => ({
  detectConjunctiva: vi.fn(async () => ({ predictions: [{ confidence: 0.9 }] })),
  classifyAnemia: vi.fn(async () => ({
    predictions: { anemia: { confidence: 0.2 }, non_anemia: { confidence: 0.8 } },
    predicted_classes: ['non_anemia'],
  })),
  modelIds: () => ({ eye: 'eye/1', anemia: 'anemia/1' }),
}));

import { detectConjunctiva } from '../../src/modules/scans/roboflow.client.js';
import {
  api,
  codeFrom,
  confirmUser,
  createLoggedInUser,
  expectError,
  jpegBuffer,
  lastEmailTo,
  login,
  nextEmail,
  PASSWORD,
  uniqueEmail,
  useTestDatabase,
} from '../helpers.js';
import { User } from '../../src/modules/users/user.model.js';
import { Scan } from '../../src/modules/scans/scan.model.js';
import { DISCLAIMER_VERSION } from '../../src/modules/users/disclaimer.js';
import { activationEmail } from '../../src/common/services/email-templates.js';

useTestDatabase();
beforeEach(() => vi.clearAllMocks());

const scanUpload = (auth) =>
  api()
    .post('/api/v2/scans')
    .set(auth)
    .attach('image', jpegBuffer(), { filename: 'eye.jpg', contentType: 'image/jpeg' });

describe('disclaimer consent', () => {
  it('is required to register through /api/v2 and is recorded with its version', async () => {
    const email = uniqueEmail();
    const body = { userName: 'Consent User', email, password: PASSWORD, confirmPassword: PASSWORD };
    expectError(await api().post('/api/v2/auth/register').send(body), 400, 'VALIDATION_ERROR');
    expectError(
      await api()
        .post('/api/v2/auth/register')
        .send({ ...body, acceptedDisclaimer: false }),
      400,
      'VALIDATION_ERROR',
    );

    const res = await api()
      .post('/api/v2/auth/register')
      .send({ ...body, acceptedDisclaimer: true })
      .expect(201);
    expect(res.body.data.user.consent).toMatchObject({
      disclaimerAccepted: true,
      disclaimerVersion: DISCLAIMER_VERSION,
    });
    expect(res.body.data.user.consent.disclaimerAcceptedAt).toBeTruthy();
  });

  it('refuses sign-up when the disclaimer shown is no longer the current one', async () => {
    const body = {
      userName: 'Version User',
      email: uniqueEmail('version'),
      password: PASSWORD,
      confirmPassword: PASSWORD,
      acceptedDisclaimer: true,
    };
    expectError(
      await api()
        .post('/api/v2/auth/register')
        .send({ ...body, disclaimerVersion: '2020-01-01' }),
      409,
      'DISCLAIMER_OUTDATED',
    );
    expect(await User.countDocuments({ email: body.email })).toBe(0);
    const res = await api()
      .post('/api/v2/auth/register')
      .send({ ...body, disclaimerVersion: DISCLAIMER_VERSION })
      .expect(201);
    expect(res.body.data.user.consent.disclaimerVersion).toBe(DISCLAIMER_VERSION);
  });

  it('never changes an existing unconfirmed account from an unauthenticated sign-up', async () => {
    const email = uniqueEmail('again');
    await api()
      .post('/auth/register')
      .send({ userName: 'First Try', email, password: PASSWORD, confirmPassword: PASSWORD })
      .expect(200);

    const again = await api()
      .post('/api/v2/auth/register')
      .send({
        userName: 'Someone Else',
        email,
        password: 'Different123',
        confirmPassword: 'Different123',
        acceptedDisclaimer: true,
        language: 'ar',
      })
      .expect(200);
    expect(again.body.data.user.consent.disclaimerAccepted).toBe(false);

    const stored = await User.findOne({ email }).lean();
    expect(stored).toMatchObject({ userName: 'First Try', language: 'en' });
    expect(stored.consent?.disclaimerVersion).toBeUndefined();
    // The fresh link is written in the language of the request that asked for it.
    expect(lastEmailTo(email).subject).toMatch(/تأكيد حسابك/);
  });

  it('serves the current disclaimer text in English and Arabic', async () => {
    const en = await api().get('/api/v2/users/disclaimer').expect(200);
    expect(en.body.data).toMatchObject({ version: DISCLAIMER_VERSION, language: 'en' });
    expect(en.body.data.text).toMatch(/not a medical diagnosis/);

    const ar = await api()
      .get('/api/v2/users/disclaimer')
      .set('Accept-Language', 'ar-EG,ar;q=0.9')
      .expect(200);
    expect(ar.body.data.language).toBe('ar');
    expect(ar.body.data.text).toMatch(/ليست تشخيصًا طبيًا/);

    const forced = await api()
      .get('/api/v2/users/disclaimer?lang=ar')
      .set('Accept-Language', 'en')
      .expect(200);
    expect(forced.body.data.language).toBe('ar');
  });

  it('blocks scans until an account without consent (e.g. from v1) accepts the current version', async () => {
    const { auth, user } = await createLoggedInUser();
    await User.collection.updateOne(
      { _id: new mongoose.Types.ObjectId(user.id) },
      { $unset: { consent: 1 } },
    );

    expectError(await scanUpload(auth), 403, 'CONSENT_REQUIRED');
    expect(detectConjunctiva).not.toHaveBeenCalled();

    expectError(
      await api().post('/api/v2/users/me/consent').set(auth).send({ disclaimerVersion: '2020-01-01' }),
      409,
      'DISCLAIMER_OUTDATED',
    );
    const accepted = await api()
      .post('/api/v2/users/me/consent')
      .set(auth)
      .send({ disclaimerVersion: DISCLAIMER_VERSION })
      .expect(200);
    expect(accepted.body.data.user.consent.disclaimerAccepted).toBe(true);
    await scanUpload(auth).expect(201);
  });

  it('does not affect the legacy v1 routes', async () => {
    const email = uniqueEmail('legacy');
    await api()
      .post('/auth/register')
      .send({ userName: 'OldApp', email, password: PASSWORD, confirmPassword: PASSWORD })
      .expect(200);
    const stored = await User.findOne({ email }).lean();
    expect(stored.consent?.disclaimerVersion).toBeUndefined();
    await confirmUser(email);
    await api()
      .post('/model')
      .attach('image', jpegBuffer(), { filename: 'eye.jpg', contentType: 'image/jpeg' })
      .expect(200);
  });
});

describe('scan trend', () => {
  it('returns weekly buckets of the user own scans only', async () => {
    const alice = await createLoggedInUser();
    const bob = await createLoggedInUser();
    const daysAgo = (d) => new Date(Date.now() - d * 24 * 60 * 60 * 1000);
    await Scan.insertMany([
      {
        user: alice.user.id,
        result: 'anemia',
        isAnemic: true,
        classConfidences: { anemia: 0.9 },
        createdAt: daysAgo(40),
      },
      {
        user: alice.user.id,
        result: 'non_anemia',
        isAnemic: false,
        classConfidences: { anemia: 0.2 },
        createdAt: daysAgo(3),
      },
      { user: alice.user.id, result: 'non_anemia', isAnemic: false, createdAt: daysAgo(200) },
      { user: bob.user.id, result: 'anemia', isAnemic: true, createdAt: daysAgo(1) },
    ]);

    const res = await api().get('/api/v2/scans/trend?days=90&tz=africa/cairo').set(alice.auth).expect(200);
    const trend = res.body.data;
    expect(trend).toMatchObject({ bucket: 'week', days: 90, timeZone: 'Africa/Cairo' });
    expect(trend.totals).toEqual({ total: 2, anemia: 1, nonAnemia: 1, inconclusive: 0 });
    expect([13, 14]).toContain(trend.points.length);
    expect(trend.points.reduce((n, p) => n + p.total, 0)).toBe(2);
    expect(trend.points.filter((p) => p.total > 0).map((p) => p.averageAnemiaConfidence)).toEqual([0.9, 0.2]);
    for (let i = 1; i < trend.points.length; i += 1) {
      expect(trend.points[i].start).toBe(trend.points[i - 1].end);
    }
    expect(new Date(trend.to).getTime()).toBeGreaterThan(Date.now());

    const fixed = await api().get('/api/v2/scans/trend?tzOffset=-300').set(alice.auth).expect(200);
    expect(fixed.body.data.timeZone).toBe('-05:00');

    const monthly = await api().get('/api/v2/scans/trend?days=365&bucket=month').set(alice.auth).expect(200);
    expect(monthly.body.data).toMatchObject({ bucket: 'month', timeZone: 'UTC' });
    expect(monthly.body.data.totals.total).toBe(3);
  });

  it('validates its parameters and requires authentication', async () => {
    const { auth } = await createLoggedInUser();
    expectError(await api().get('/api/v2/scans/trend'), 401, 'TOKEN_MISSING');
    for (const q of [
      'days=3',
      'days=1000',
      'bucket=day',
      'tzOffset=900',
      'tz=Mars/Olympus',
      'tz=Africa/Cairo&tzOffset=180',
      'tz=<script>',
    ]) {
      expectError(await api().get(`/api/v2/scans/trend?${q}`).set(auth), 400, 'VALIDATION_ERROR');
    }
  });
});

describe('email language', () => {
  it('sends Arabic, right-to-left emails to users who chose Arabic at sign-up', async () => {
    const email = uniqueEmail('ar');
    await api()
      .post('/api/v2/auth/register')
      .send({
        userName: 'سارة أحمد',
        email,
        password: PASSWORD,
        confirmPassword: PASSWORD,
        acceptedDisclaimer: true,
        language: 'ar',
      })
      .expect(201);
    const mail = lastEmailTo(email);
    expect(mail.subject).toMatch(/تأكيد حسابك/);
    expect(mail.html).toContain('dir="rtl"');
    expect(mail.html).toContain('lang="ar"');
    expect(mail.html).toContain('سارة أحمد');
    expect(mail.text).toMatch(/مرحبًا سارة أحمد/);
  });

  it('escapes user-controlled values in Arabic templates too', () => {
    const { html } = activationEmail({
      userName: '<b>x</b>',
      link: 'https://example.com/?a=1&b="2"',
      ttlHours: 24,
      lang: 'ar',
    });
    expect(html).toContain('&lt;b&gt;x&lt;/b&gt;');
    expect(html).not.toContain('<b>x</b>');
    expect(html).toContain('&amp;b=&quot;2&quot;');
  });

  it('falls back to the Accept-Language header, then to English', async () => {
    const arEmail = uniqueEmail('ar-header');
    await api()
      .post('/api/v2/auth/register')
      .set('Accept-Language', 'ar-EG,ar;q=0.9,en;q=0.5')
      .send({
        userName: 'Header User',
        email: arEmail,
        password: PASSWORD,
        confirmPassword: PASSWORD,
        acceptedDisclaimer: true,
      })
      .expect(201);
    expect((await User.findOne({ email: arEmail })).language).toBe('ar');

    const enEmail = uniqueEmail('no-header');
    await api()
      .post('/api/v2/auth/register')
      .send({
        userName: 'Plain User',
        email: enEmail,
        password: PASSWORD,
        confirmPassword: PASSWORD,
        acceptedDisclaimer: true,
      })
      .expect(201);
    expect(lastEmailTo(enEmail).subject).toMatch(/^Confirm your/);
  });

  it('can be changed in the profile and applies to later emails (reset code)', async () => {
    const { auth, credentials } = await createLoggedInUser();
    const res = await api().patch('/api/v2/users/me').set(auth).send({ language: 'ar' }).expect(200);
    expect(res.body.data.user.language).toBe('ar');
    expectError(
      await api().patch('/api/v2/users/me').set(auth).send({ language: 'fr' }),
      400,
      'VALIDATION_ERROR',
    );
    expectError(await api().patch('/api/v2/users/me').set(auth).send({}), 400, 'VALIDATION_ERROR');

    const mail = await nextEmail(credentials.email, () =>
      api().post('/api/v2/auth/forgot-password').send({ email: credentials.email }).expect(200),
    );
    expect(mail.subject).toMatch(/رمز إعادة تعيين كلمة المرور/);
    expect(mail.html).toContain('dir="rtl"');
    expect(codeFrom(mail)).toMatch(/^\d{6}$/);
    await login(credentials.email);
  });

  it('localizes the API-hosted confirmation page from Accept-Language', async () => {
    const email = uniqueEmail('page');
    await api()
      .post('/api/v2/auth/register')
      .send({
        userName: 'Page User',
        email,
        password: PASSWORD,
        confirmPassword: PASSWORD,
        acceptedDisclaimer: true,
      })
      .expect(201);
    const token = lastEmailTo(email).text.match(/confirm-email\/([A-Za-z0-9_-]+)/)[1];
    const page = await api()
      .get(`/api/v2/auth/confirm-email/${token}`)
      .set('Accept', 'text/html')
      .set('Accept-Language', 'ar')
      .expect(200);
    expect(page.text).toContain('dir="rtl"');
    expect(page.text).toContain('تم تأكيد البريد الإلكتروني');
    const again = await api()
      .get(`/api/v2/auth/confirm-email/${token}`)
      .set('Accept', 'text/html')
      .expect(400);
    expect(again.text).toContain('Link not valid');
  });
});
