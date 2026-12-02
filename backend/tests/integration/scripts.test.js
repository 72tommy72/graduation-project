import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { describe, expect, it } from 'vitest';
import { runMigration } from '../../scripts/migrate-v2.js';
import { setAdminRole } from '../../scripts/make-admin.js';
import { api, createLoggedInUser, login, registerUser, useTestDatabase } from '../helpers.js';
import { User } from '../../src/modules/users/user.model.js';

useTestDatabase();

const silent = { error: () => {} };
const users = () => mongoose.connection.db.collection('users');

/** A user document exactly as v1 stored it. */
const v1User = async (overrides = {}) => ({
  userName: 'legacyuser',
  email: `legacy.${Math.random().toString(36).slice(2)}@example.com`,
  password: await bcrypt.hash('abc', 4),
  isConfirmed: true,
  isLogged: true,
  status: 'online',
  profileImage: {
    url: 'https://res.cloudinary.com/dulsrsc7l/image/upload/v1708529706/l60Hf_flogsg.png',
    id: 'l60Hf_flogsg',
  },
  weight: 70,
  ...overrides,
});

describe('migrate-v2', () => {
  it('converts v1 documents, keeps pending activation links working and drops raw tokens', async () => {
    const activationCode = 'f'.repeat(128);
    const confirmed = await v1User({ forgetCode: '123456' });
    const pending = await v1User({ isConfirmed: false, activationCode, email: 'Pending.User@Example.com ' });
    await users().insertMany([confirmed, pending]);
    await mongoose.connection.db.collection('tokens').insertOne({ token: 'raw.jwt.value', isValid: true });
    await mongoose.connection.db.collection('images').insertOne({ tmp: true });
    await mongoose.connection.db.collection('images').deleteMany({});

    const dry = await runMigration({ dryRun: true, log: silent });
    expect(dry).toMatchObject({
      usersUpdated: 2,
      legacyActivationLinksMigrated: 1,
      avatarsDetached: 2,
      legacyTokensDropped: 1,
    });
    expect(await mongoose.connection.db.collection('tokens').countDocuments()).toBe(1);

    const report = await runMigration({ log: silent });
    expect(report.aborted).toBe(false);
    expect(report.indexes.User).toBe('ok');

    const migratedConfirmed = await users().findOne({ email: confirmed.email });
    expect(migratedConfirmed).not.toHaveProperty('forgetCode');
    expect(migratedConfirmed).not.toHaveProperty('isLogged');
    expect(migratedConfirmed).not.toHaveProperty('status');
    expect(migratedConfirmed.profileImage).toEqual({ url: null, id: null });
    expect(migratedConfirmed.createdAt).toEqual(migratedConfirmed._id.getTimestamp());
    expect(migratedConfirmed.role).toBe('user');

    const migratedPending = await users().findOne({ email: 'pending.user@example.com' });
    expect(migratedPending).not.toHaveProperty('activationCode');
    expect(migratedPending.activationTokenHash).toMatch(/^[a-f0-9]{64}$/);

    await api().get(`/api/v2/auth/confirm-email/${activationCode}`).expect(200);
    await login('pending.user@example.com', 'abc');
    await login(confirmed.email, 'abc');

    const collections = (await mongoose.connection.db.listCollections().toArray()).map((c) => c.name);
    expect(collections).not.toContain('tokens');
    expect(collections).not.toContain('images');

    const again = await runMigration({ log: silent });
    expect(again.usersUpdated).toBe(0);
  });

  it('converts metre heights and quarantines other out-of-range health values without deleting them', async () => {
    const metres = await v1User({ height: 1.72, weight: 64 });
    const broken = await v1User({
      height: 9000,
      illnesses: 'y'.repeat(1500),
      category: 'athlete',
      weight: 80,
    });
    await users().insertMany([metres, broken]);

    const report = await runMigration({ log: silent });
    expect(report).toMatchObject({ healthValuesConverted: 1, healthValuesQuarantined: 3 });

    const a = await users().findOne({ email: metres.email });
    expect(a.height).toBe(172);
    const b = await users().findOne({ email: broken.email });
    expect(b).not.toHaveProperty('height');
    expect(b).not.toHaveProperty('illnesses');
    expect(b).not.toHaveProperty('category');
    expect(b.weight).toBe(80);
    expect(b.legacyHealthData).toMatchObject({ height: 9000, category: 'athlete' });
    expect(b.legacyHealthData.illnesses).toHaveLength(1500);

    const me = await login(broken.email, 'abc');
    expect(me.user.healthProfile).toMatchObject({ height: null, weight: 80, category: null });
    expect(JSON.stringify(me)).not.toContain('legacyHealthData');
  });

  it('stops before changing anything when two accounts share an email', async () => {
    await users()
      .dropIndexes()
      .catch(() => undefined);
    const a = await v1User({ email: 'twin@example.com', status: 'online' });
    const b = await v1User({ email: 'Twin@example.com' });
    await users().insertMany([a, b]);

    const report = await runMigration({ log: silent });
    expect(report.aborted).toBe(true);
    expect(report.duplicates).toEqual([{ email: 'twin@example.com', ids: expect.any(Array) }]);
    expect(await users().countDocuments({ status: 'online' })).toBe(2);
  });
});

describe('make-admin', () => {
  it('grants and revokes the admin role for confirmed users only', async () => {
    const { credentials, auth } = await createLoggedInUser();
    await expect(setAdminRole(credentials.email.toUpperCase())).resolves.toEqual({
      email: credentials.email,
      role: 'admin',
    });
    await api().get('/api/v2/admin/stats').set(auth).expect(200);

    await setAdminRole(credentials.email, { revoke: true });
    await api().get('/api/v2/admin/stats').set(auth).expect(403);

    const pending = await registerUser();
    await expect(setAdminRole(pending.email)).rejects.toThrow(/not confirmed/);
    await expect(setAdminRole('nobody@example.com')).rejects.toThrow(/No account/);
    await expect(setAdminRole('')).rejects.toThrow(/Usage/);
    expect((await User.findOne({ email: pending.email })).role).toBe('user');
  });
});
