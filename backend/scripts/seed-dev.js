/**
 * Demo data for frontend development (refuses to run in production).
 *
 *   npm run db:seed
 *
 * Re-running replaces the previous demo data. Only accounts matching
 * `demo.*@example.com` are touched — real accounts in the same database are left alone.
 *
 * Safety: refuses production, and refuses databases that are not on this machine (localhost
 * or the docker-compose `mongo` service) unless you pass `--allow-remote`. The admin gets a
 * NEW RANDOM password on every run (printed at the end) so no known admin password can exist
 * in a shared database.
 *
 * Creates:
 *  - demo.admin@example.com   / (random)    → admin (dashboard + users list)
 *  - demo.user@example.com    / DemoUser1   → full health profile + 18 scans over 3 months
 *  - demo.new@example.com     / DemoUser1   → confirmed, no health profile, no scans (empty states)
 *  - demo.pending@example.com / DemoUser1   → registered but not confirmed
 *  - demo.legacy@example.com  / DemoUser1   → old v1-style account: has not accepted the
 *                                              disclaimer yet (POST /scans → CONSENT_REQUIRED)
 *  - demo.user01..20@example.com / DemoUser1 → filler accounts for admin pagination
 */
import { randomBytes } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import mongoose from 'mongoose';
import { hashPassword } from '../src/common/utils/password.js';
import { User } from '../src/modules/users/user.model.js';
import { Scan } from '../src/modules/scans/scan.model.js';
import { Session } from '../src/modules/auth/session.model.js';
import { DISCLAIMER_VERSION } from '../src/modules/users/disclaimer.js';

const DAY_MS = 24 * 60 * 60 * 1000;
export const DEMO_EMAIL_PATTERN = /^demo\.[^@]*@example\.com$/;
export const DEMO_USER_PASSWORD = 'DemoUser1';
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]', '::1', 'mongo', 'host.docker.internal']);

/** Throws unless every host in the MongoDB URI is local (or remote seeding was explicitly allowed). */
export const assertSafeSeedTarget = (uri, { allowRemote = false } = {}) => {
  if (allowRemote) return;
  if (uri.startsWith('mongodb+srv://')) {
    throw new Error(
      'Refusing to seed a remote (mongodb+srv) database. Pass --allow-remote if you really mean it.',
    );
  }
  const hostList = uri
    .replace(/^mongodb:\/\//, '')
    .split('/')[0]
    .split('@')
    .pop();
  const hosts = hostList.split(',').map((h) => h.replace(/:\d+$/, '').toLowerCase());
  const remote = hosts.filter((h) => !LOCAL_HOSTS.has(h));
  if (remote.length) {
    throw new Error(
      `Refusing to seed a non-local database (${remote.join(', ')}). Pass --allow-remote if you really mean it.`,
    );
  }
};

const randomAdminPassword = () => `Adm1n-${randomBytes(9).toString('base64url')}`;

const daysAgo = (now, days, hour = 10) => {
  const date = new Date(now.getTime() - days * DAY_MS);
  date.setUTCHours(hour, 15, 0, 0);
  return date;
};

/** A believable history: anemia early on, improving after treatment, a couple of retakes. */
const demoScanPlan = [
  ['anemia', 0.91],
  ['anemia', 0.88],
  ['inconclusive', null],
  ['anemia', 0.84],
  ['anemia', 0.79],
  ['non_anemia', 0.62],
  ['anemia', 0.71],
  ['non_anemia', 0.74],
  ['non_anemia', 0.8],
  ['inconclusive', null],
  ['non_anemia', 0.83],
  ['non_anemia', 0.86],
  ['non_anemia', 0.9],
  ['non_anemia', 0.87],
  ['non_anemia', 0.92],
  ['non_anemia', 0.89],
  ['non_anemia', 0.93],
  ['non_anemia', 0.94],
];

const scanDoc = (userId, result, confidence, createdAt) => {
  const anemia = result === 'anemia' ? confidence : result === 'non_anemia' ? 1 - confidence : 0.5;
  return {
    user: userId,
    result,
    isAnemic: result === 'inconclusive' ? null : result === 'anemia',
    confidence,
    classConfidences: {
      anemia: Math.round(anemia * 100) / 100,
      nonAnemia: Math.round((1 - anemia) * 100) / 100,
    },
    eyeDetectionConfidence: 0.9,
    models: { eye: 'seed/conjunctiva', anemia: 'seed/anemia' },
    createdAt,
    updatedAt: createdAt,
  };
};

export const removeDemoData = async () => {
  const ids = (await User.find({ email: DEMO_EMAIL_PATTERN }).select('_id').lean()).map((u) => u._id);
  await Promise.all([
    Scan.deleteMany({ user: { $in: ids } }),
    Session.deleteMany({ user: { $in: ids } }),
    User.deleteMany({ _id: { $in: ids } }),
  ]);
  return ids.length;
};

export const runSeed = async ({
  now = new Date(),
  fillerUsers = 20,
  adminPassword = randomAdminPassword(),
} = {}) => {
  await removeDemoData();
  const [adminHash, userHash] = await Promise.all([
    hashPassword(adminPassword),
    hashPassword(DEMO_USER_PASSWORD),
  ]);

  // Accounts made with the v2 app accepted the disclaimer when they signed up.
  const signedUpWithConsent = (doc) => ({
    ...doc,
    consent: { disclaimerVersion: DISCLAIMER_VERSION, disclaimerAcceptedAt: doc.createdAt ?? now },
  });
  const base = { isConfirmed: true, password: userHash };
  const [admin, demo] = await User.create([
    signedUpWithConsent({
      ...base,
      userName: 'Demo Admin',
      email: 'demo.admin@example.com',
      password: adminHash,
      role: 'admin',
      lastLoginAt: daysAgo(now, 1),
      createdAt: daysAgo(now, 120),
    }),
    signedUpWithConsent({
      ...base,
      userName: 'Sara Ahmed',
      email: 'demo.user@example.com',
      category: 'Adult female not p',
      weight: 62,
      height: 165,
      vegetarian: 'no',
      b12: 'low',
      illnesses: 'none',
      medications: 'iron supplements',
      period: 'regular',
      lastLoginAt: daysAgo(now, 0, 8),
      createdAt: daysAgo(now, 95),
    }),
    signedUpWithConsent({
      ...base,
      userName: 'New Demo User',
      email: 'demo.new@example.com',
      createdAt: daysAgo(now, 2),
    }),
    signedUpWithConsent({
      ...base,
      userName: 'Pending Demo User',
      email: 'demo.pending@example.com',
      isConfirmed: false,
      createdAt: now,
    }),
    {
      userName: 'Legacy Demo User',
      email: 'demo.legacy@example.com',
      password: userHash,
      isConfirmed: true,
      createdAt: daysAgo(now, 400),
    },
  ]);

  const scans = demoScanPlan.map(([result, confidence], i) =>
    scanDoc(demo._id, result, confidence, daysAgo(now, 90 - i * 5, 8 + (i % 10))),
  );

  const categories = ['Adult males', 'Adult female not p', 'Young children', 'Adult female p', 'Infants'];
  const fillers = Array.from({ length: fillerUsers }, (_, i) => {
    const n = String(i + 1).padStart(2, '0');
    const complete = i % 3 !== 0;
    return signedUpWithConsent({
      userName: `Demo User ${n}`,
      email: `demo.user${n}@example.com`,
      password: userHash,
      language: i % 5 === 0 ? 'ar' : 'en',
      isConfirmed: i % 7 !== 6,
      createdAt: daysAgo(now, (i * 3) % 60),
      lastLoginAt: i % 4 === 0 ? undefined : daysAgo(now, i % 9),
      ...(complete
        ? {
            category: categories[i % categories.length],
            weight: 55 + (i % 30),
            height: 150 + (i % 35),
            vegetarian: i % 5 === 0 ? 'yes' : 'no',
            b12: i % 4 === 0 ? 'low' : 'normal',
            illnesses: 'none',
            period: 'not applicable',
          }
        : {}),
    });
  });
  const createdFillers = await User.insertMany(fillers);
  createdFillers.forEach((user, i) => {
    for (let k = 0; k < i % 4; k += 1) {
      const result = (i + k) % 5 === 0 ? 'anemia' : (i + k) % 7 === 0 ? 'inconclusive' : 'non_anemia';
      scans.push(
        scanDoc(user._id, result, result === 'inconclusive' ? null : 0.8, daysAgo(now, (i + k * 11) % 30)),
      );
    }
  });
  await Scan.insertMany(scans);

  return {
    users: 5 + createdFillers.length,
    scans: scans.length,
    accounts: [
      { role: 'admin', email: admin.email, password: adminPassword },
      { role: 'user (history)', email: demo.email, password: DEMO_USER_PASSWORD },
      { role: 'user (empty)', email: 'demo.new@example.com', password: DEMO_USER_PASSWORD },
      { role: 'user (unconfirmed)', email: 'demo.pending@example.com', password: DEMO_USER_PASSWORD },
      { role: 'user (no consent yet)', email: 'demo.legacy@example.com', password: DEMO_USER_PASSWORD },
    ],
  };
};

const main = async () => {
  const { config } = await import('../src/config/env.js');
  if (config.isProduction) {
    throw new Error('Refusing to seed demo data in production (NODE_ENV=production or unset).');
  }
  assertSafeSeedTarget(config.mongo.uri, { allowRemote: process.argv.includes('--allow-remote') });
  await mongoose.connect(config.mongo.uri, { autoIndex: false });
  try {
    const result = await runSeed();
    console.log(`Seeded ${result.users} demo users and ${result.scans} scans.\n`);
    console.table(result.accounts);
  } finally {
    await mongoose.disconnect();
  }
};

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  main().catch((err) => {
    console.error(err.message);
    process.exit(1);
  });
}
