import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { assertSafeSeedTarget, runSeed } from '../../scripts/seed-dev.js';
import { MOCK_SCENARIOS, pickScenario } from '../../src/modules/scans/roboflow.mock.js';
import { config } from '../../src/config/env.js';
import { User } from '../../src/modules/users/user.model.js';
import { Scan } from '../../src/modules/scans/scan.model.js';
import {
  api,
  bearer,
  createLoggedInUser,
  expectError,
  jpegBuffer,
  login,
  useTestDatabase,
} from '../helpers.js';

useTestDatabase();

describe('Roboflow mock mode (development)', () => {
  beforeEach(() => {
    config.roboflow.mock = true;
  });
  afterEach(() => {
    config.roboflow.mock = false;
  });

  const upload = (auth, buffer = jpegBuffer(), scenario) => {
    const req = api().post('/api/v2/scans').set(auth);
    if (scenario) req.set('X-Mock-Result', scenario);
    return req.attach('image', buffer, { filename: 'eye.jpg', contentType: 'image/jpeg' });
  };

  it('runs the full pipeline without calling Roboflow and marks the scan as mock', async () => {
    const { auth, user } = await createLoggedInUser();
    const res = await upload(auth, jpegBuffer(), 'anemia').expect(201);
    expect(res.body.data.scan).toMatchObject({ result: 'anemia', isAnemic: true });
    expect(res.body.data.scan.confidence).toBeGreaterThanOrEqual(0.7);
    const stored = await Scan.findOne({ user: user.id }).lean();
    expect(stored.models).toEqual({ eye: 'mock/conjunctiva', anemia: 'mock/anemia' });
  });

  it('can force every state the result screens need', async () => {
    const { auth } = await createLoggedInUser();
    expect((await upload(auth, jpegBuffer(), 'non_anemia').expect(201)).body.data.scan.result).toBe(
      'non_anemia',
    );
    expect((await upload(auth, jpegBuffer(), 'inconclusive').expect(201)).body.data.scan.result).toBe(
      'inconclusive',
    );
    expectError(await upload(auth, jpegBuffer(), 'not_eye'), 422, 'NOT_AN_EYE_IMAGE');
  });

  it('gives the same photo the same result, and ignores unknown scenarios', async () => {
    const { auth } = await createLoggedInUser();
    const outcome = async (res) =>
      res.status === 201 ? res.body.data.scan.result : `${res.status} ${res.body.error.code}`;
    const first = await outcome(await upload(auth, jpegBuffer(), 'surprise-me'));
    const second = await outcome(await upload(auth, jpegBuffer()));
    expect(first).toMatch(/^(non_anemia|anemia|inconclusive|422 NOT_AN_EYE_IMAGE)$/);
    expect(second).toBe(first);
  });

  it('marks simulated results so the app can badge them', async () => {
    const { auth } = await createLoggedInUser();
    const res = await upload(auth, jpegBuffer(), 'anemia').expect(201);
    expect(res.body.data.scan.simulated).toBe(true);
  });

  it('is ignored unless mock mode is on', async () => {
    config.roboflow.mock = false;
    const original = config.roboflow.apiKey;
    config.roboflow.apiKey = undefined;
    try {
      const { auth } = await createLoggedInUser();
      expectError(await upload(auth, jpegBuffer(), 'anemia'), 503, 'FEATURE_NOT_CONFIGURED');
    } finally {
      config.roboflow.apiKey = original;
    }
  });

  it('reaches every scenario from image hashes', () => {
    const seen = new Set();
    for (let i = 0; i < 200; i += 1) seen.add(pickScenario(Buffer.from(`image-${i}`).toString('base64')));
    expect([...seen].sort()).toEqual([...MOCK_SCENARIOS].sort());
  });
});

describe('demo seed', () => {
  it('creates ready-to-use demo accounts and history, and is safe to re-run', async () => {
    const real = await createLoggedInUser();

    const fixed = { now: new Date('2026-09-24T12:00:00Z'), adminPassword: 'TestAdmin1' };
    const first = await runSeed(fixed);
    const second = await runSeed(fixed);
    expect(second).toEqual(first);
    expect(first.users).toBe(25);

    const demo = await login('demo.user@example.com', 'DemoUser1');
    expect(demo.user.healthProfileComplete).toBe(true);
    const history = await api()
      .get('/api/v2/scans?limit=50')
      .set(bearer(demo.tokens.accessToken))
      .expect(200);
    expect(history.body.meta.total).toBe(18);

    const admin = await login('demo.admin@example.com', 'TestAdmin1');
    const stats = await api().get('/api/v2/admin/stats').set(bearer(admin.tokens.accessToken)).expect(200);
    expect(stats.body.data.users.total).toBe(26); // 25 demo + the real account
    expect(stats.body.data.scans.total).toBe(first.scans);

    const empty = await login('demo.new@example.com', 'DemoUser1');
    const summary = await api()
      .get('/api/v2/scans/summary')
      .set(bearer(empty.tokens.accessToken))
      .expect(200);
    expect(summary.body.data.totalScans).toBe(0);

    await api()
      .post('/api/v2/auth/login')
      .send({ email: 'demo.pending@example.com', password: 'DemoUser1' })
      .expect(403);

    const demoScans = await api()
      .get('/api/v2/scans?limit=1')
      .set(bearer(demo.tokens.accessToken))
      .expect(200);
    expect(demoScans.body.data.scans[0].simulated).toBe(true);

    // Consent is recorded when each account signed up; the legacy demo account has none.
    const seeded = await User.find({ email: /^demo\./ }).lean();
    for (const u of seeded) {
      if (u.email === 'demo.legacy@example.com') expect(u.consent?.disclaimerVersion).toBeUndefined();
      else expect(u.consent.disclaimerAcceptedAt.getTime()).toBe(u.createdAt.getTime());
    }
    const legacyDemo = await login('demo.legacy@example.com', 'DemoUser1');
    expect(legacyDemo.user.consent.disclaimerAccepted).toBe(false);

    // Real accounts are never touched.
    expect(await User.countDocuments({ email: real.credentials.email })).toBe(1);
  });
});

describe('seed safety', () => {
  it('generates a new random admin password on every run', async () => {
    const a = await runSeed({ fillerUsers: 0 });
    const b = await runSeed({ fillerUsers: 0 });
    const pw = (r) => r.accounts.find((x) => x.role === 'admin').password;
    expect(pw(a)).not.toBe(pw(b));
    expect(pw(a)).not.toBe('DemoAdmin1');
  });

  it('only targets local databases unless explicitly allowed', () => {
    for (const ok of [
      'mongodb://127.0.0.1:27017/anemia',
      'mongodb://localhost/anemia',
      'mongodb://mongo:27017/anemia',
      'mongodb://user:pw@localhost:27017/x',
    ]) {
      expect(() => assertSafeSeedTarget(ok)).not.toThrow();
    }
    for (const bad of [
      'mongodb+srv://user:pw@cluster0.abcde.mongodb.net/anemia',
      'mongodb://db.example.com:27017/anemia',
      'mongodb://localhost:27017,db2.example.com:27017/anemia',
    ]) {
      expect(() => assertSafeSeedTarget(bad)).toThrow(/Refusing/);
    }
    expect(() => assertSafeSeedTarget('mongodb+srv://x.mongodb.net/y', { allowRemote: true })).not.toThrow();
  });
});
