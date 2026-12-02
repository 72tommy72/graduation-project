/**
 * One-off migration from the v1 data layout to v2. Safe to re-run (idempotent).
 *
 *   npm run db:migrate -- --dry-run            # report only, change nothing
 *   npm run db:migrate                         # apply
 *   npm run db:migrate -- --keep-legacy-tokens # do not drop the old `tokens` collection
 *
 * What it does:
 *  1. Refuses to continue if two accounts share an email (v1 had no unique index) — those
 *     must be merged/removed by a human first, then the unique index can be built.
 *  2. Normalises emails, backfills createdAt from the ObjectId and a default role.
 *  3. Replaces plaintext v1 activation codes with their SHA-256 hash (+7 day expiry), so
 *     confirmation links that were already emailed keep working.
 *  4. Removes plaintext reset codes and fields v2 no longer uses (isLogged, status).
 *  5. Detaches users from the shared default avatar id that v1 overwrote on every upload.
 *  5b. Health values that break the v2 rules (v1 validated almost nothing): heights clearly
 *     entered in metres are converted to cm; anything else is moved, unchanged, to
 *     `legacyHealthData.<field>` (kept in the database, not exposed by the API) so it can
 *     never block a login or a profile update. Nothing is deleted.
 *  6. Drops v1's `tokens` collection (raw, never-expiring JWTs; v2 does not read it).
 *  7. Builds the v2 indexes (unique email, sessions TTL, scans by user/date).
 */
import { pathToFileURL } from 'node:url';
import mongoose from 'mongoose';
import { sha256 } from '../src/common/utils/crypto.js';
import { HEALTH_FIELDS, LEGACY_DEFAULT_AVATAR_ID } from '../src/modules/users/user.constants.js';
import { User } from '../src/modules/users/user.model.js';
import { Session } from '../src/modules/auth/session.model.js';
import { Scan } from '../src/modules/scans/scan.model.js';

const LEGACY_ACTIVATION_GRACE_DAYS = 7;
const DAY_MS = 24 * 60 * 60 * 1000;
const V1_ONLY_FIELDS = ['forgetCode', 'isLogged', 'status'];

const collectionExists = async (db, name) => (await db.listCollections({ name }).toArray()).length > 0;

const findDuplicateEmails = async (users) => {
  const groups = new Map();
  const missingEmail = [];
  for await (const user of users.find({}, { projection: { email: 1 } })) {
    const key = typeof user.email === 'string' ? user.email.trim().toLowerCase() : '';
    if (!key) {
      missingEmail.push(String(user._id));
      continue;
    }
    groups.set(key, [...(groups.get(key) ?? []), String(user._id)]);
  }
  const duplicates = [...groups.entries()]
    .filter(([, ids]) => ids.length > 1)
    .map(([email, ids]) => ({ email, ids }));
  return { duplicates, missingEmail };
};

/** Returns the health fields of a raw v1 document that fail the v2 schema rules. */
const invalidHealthFields = (raw) => {
  const probe = new User(Object.fromEntries(HEALTH_FIELDS.filter((f) => f in raw).map((f) => [f, raw[f]])));
  const errors = probe.validateSync(HEALTH_FIELDS)?.errors ?? {};
  return HEALTH_FIELDS.filter((field) => field in errors);
};

const looksLikeMetres = (value) => typeof value === 'number' && value >= 0.3 && value <= 2.8;

const buildUserUpdate = (user, now, stats) => {
  const $set = {};
  const $unset = {};

  for (const field of invalidHealthFields(user)) {
    if (field === 'height' && looksLikeMetres(user.height)) {
      $set.height = Math.round(user.height * 1000) / 10;
      stats.healthValuesConverted += 1;
    } else {
      $set[`legacyHealthData.${field}`] = user[field];
      $unset[field] = '';
      stats.healthValuesQuarantined += 1;
    }
  }

  if (typeof user.email === 'string') {
    const normalized = user.email.trim().toLowerCase();
    if (normalized !== user.email) $set.email = normalized;
  }
  if (!user.createdAt) $set.createdAt = user._id.getTimestamp();
  if (!user.updatedAt) $set.updatedAt = now;
  if (!user.role) $set.role = 'user';

  if (typeof user.activationCode === 'string' && user.activationCode) {
    if (!user.isConfirmed) {
      $set.activationTokenHash = sha256(user.activationCode);
      $set.activationExpiresAt = new Date(now.getTime() + LEGACY_ACTIVATION_GRACE_DAYS * DAY_MS);
    }
    $unset.activationCode = '';
  } else if ('activationCode' in user) {
    $unset.activationCode = '';
  }

  for (const field of V1_ONLY_FIELDS) if (field in user) $unset[field] = '';

  if (user.profileImage?.id === LEGACY_DEFAULT_AVATAR_ID) {
    $set.profileImage = { url: null, id: null };
  }

  const update = {};
  if (Object.keys($set).length) update.$set = $set;
  if (Object.keys($unset).length) update.$unset = $unset;
  return Object.keys(update).length ? update : null;
};

export const runMigration = async ({ dryRun = false, keepLegacyTokens = false, log = console } = {}) => {
  const db = mongoose.connection.db;
  const users = db.collection('users');
  const now = new Date();
  const report = {
    dryRun,
    duplicates: [],
    usersWithoutEmail: [],
    usersUpdated: 0,
    legacyActivationLinksMigrated: 0,
    avatarsDetached: 0,
    legacyTokensDropped: 0,
    emptyImagesCollectionDropped: false,
    healthValuesConverted: 0,
    healthValuesQuarantined: 0,
    indexes: {},
    aborted: false,
  };

  const { duplicates, missingEmail } = await findDuplicateEmails(users);
  report.duplicates = duplicates;
  report.usersWithoutEmail = missingEmail;
  if (duplicates.length || missingEmail.length) {
    report.aborted = true;
    log.error?.(
      'Resolve duplicate / missing emails before migrating (the unique email index cannot be built otherwise).',
    );
    return report;
  }

  const operations = [];
  for await (const user of users.find({})) {
    const update = buildUserUpdate(user, now, report);
    if (!update) continue;
    if (update.$set?.activationTokenHash) report.legacyActivationLinksMigrated += 1;
    if (update.$set?.profileImage) report.avatarsDetached += 1;
    operations.push({ updateOne: { filter: { _id: user._id }, update } });
  }
  report.usersUpdated = operations.length;
  if (!dryRun && operations.length) await users.bulkWrite(operations, { ordered: false });

  if (await collectionExists(db, 'tokens')) {
    report.legacyTokensDropped = keepLegacyTokens ? 0 : await db.collection('tokens').countDocuments();
    if (!dryRun && !keepLegacyTokens) await db.collection('tokens').drop();
  }

  if (await collectionExists(db, 'images')) {
    const count = await db.collection('images').countDocuments();
    report.emptyImagesCollectionDropped = count === 0;
    if (!dryRun && count === 0) await db.collection('images').drop();
  }

  if (!dryRun) {
    for (const model of [User, Session, Scan]) {
      try {
        await model.createCollection().catch(() => undefined);
        await model.syncIndexes();
        report.indexes[model.modelName] = 'ok';
      } catch (err) {
        report.indexes[model.modelName] = `failed: ${err.message}`;
      }
    }
  }

  return report;
};

const main = async () => {
  const args = new Set(process.argv.slice(2));
  const { config } = await import('../src/config/env.js');
  await mongoose.connect(config.mongo.uri, { autoIndex: false });
  try {
    const report = await runMigration({
      dryRun: args.has('--dry-run'),
      keepLegacyTokens: args.has('--keep-legacy-tokens'),
    });
    console.log(JSON.stringify(report, null, 2));
    process.exitCode = report.aborted ? 2 : 0;
  } finally {
    await mongoose.disconnect();
  }
};

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
