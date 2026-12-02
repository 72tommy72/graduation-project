import { randomUUID } from 'node:crypto';
import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, expect, inject } from 'vitest';
import { createApp } from '../src/app.js';
import { connectDatabase, disconnectDatabase } from '../src/config/database.js';
import { clearOutbox, getOutbox } from '../src/common/services/mailer.js';
import { User } from '../src/modules/users/user.model.js';
import { Session } from '../src/modules/auth/session.model.js';
import { Scan } from '../src/modules/scans/scan.model.js';

export const app = createApp();
export const api = () => request(app);

export const PASSWORD = 'Passw0rd1';

const withDatabaseName = (baseUri, name) => {
  const url = new URL(baseUri);
  url.pathname = `/${name}`;
  return url.toString();
};

/**
 * Gives the calling test file its own database, cleans every collection between tests and
 * drops the database at the end.
 */
export const useTestDatabase = () => {
  beforeAll(async () => {
    await connectDatabase(withDatabaseName(inject('mongoUri'), `test_${randomUUID().slice(0, 8)}`));
    // Some MongoDB-compatible servers used locally lack TTL indexes; that must not stop tests.
    await Promise.allSettled([User.createIndexes(), Session.createIndexes(), Scan.createIndexes()]);
  });

  afterEach(async () => {
    await Promise.all(Object.values(mongoose.connection.collections).map((c) => c.deleteMany({})));
    clearOutbox();
  });

  afterAll(async () => {
    await mongoose.connection.dropDatabase();
    await disconnectDatabase();
  });
};

let counter = 0;
export const uniqueEmail = (prefix = 'user') => `${prefix}.${Date.now()}.${counter++}@example.com`;

export const lastEmailTo = (to) =>
  getOutbox()
    .filter((m) => m.to === to)
    .at(-1);

/** For emails sent in the background: polls the outbox until a matching message arrives. */
export const waitForEmail = async (to, subjectPattern = /./, { timeoutMs = 2000 } = {}) => {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const mail = getOutbox()
      .filter((m) => m.to === to && subjectPattern.test(m.subject))
      .at(-1);
    if (mail) return mail;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  return undefined;
};

/**
 * Runs `action` and resolves with the first NEW email sent to `to` afterwards
 * (works for emails sent in the background).
 */
export const nextEmail = async (to, action, { timeoutMs = 2000 } = {}) => {
  const before = getOutbox().filter((m) => m.to === to).length;
  await action();
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const mails = getOutbox().filter((m) => m.to === to);
    if (mails.length > before) return mails.at(-1);
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  return undefined;
};

/** Pulls the token out of a link like .../confirm-email/<token> in the email text. */
export const linkTokenFrom = (mail, segment) => {
  const match = mail?.text?.match(new RegExp(`/${segment}/([A-Za-z0-9_-]+)`));
  return match?.[1];
};

export const codeFrom = (mail) => mail?.text?.match(/\b(\d{6})\b/)?.[1];

export const registerUser = async (overrides = {}) => {
  const body = {
    userName: 'Test User',
    email: uniqueEmail(),
    password: PASSWORD,
    confirmPassword: PASSWORD,
    acceptedDisclaimer: true,
    ...overrides,
  };
  const res = await api().post('/api/v2/auth/register').send(body);
  expect(res.status).toBe(201);
  return body;
};

export const confirmUser = async (email) => {
  const token = linkTokenFrom(lastEmailTo(email), 'confirm-email');
  expect(token).toBeTruthy();
  await api().get(`/api/v2/auth/confirm-email/${token}`).expect(200);
};

export const login = async (email, password = PASSWORD) => {
  const res = await api().post('/api/v2/auth/login').send({ email, password });
  expect(res.status).toBe(200);
  return res.body.data;
};

export const bearer = (accessToken) => ({ Authorization: `Bearer ${accessToken}` });

/** Registers, confirms and logs in a fresh user. */
export const createLoggedInUser = async (overrides = {}) => {
  const credentials = await registerUser(overrides);
  await confirmUser(credentials.email);
  const { user, tokens } = await login(credentials.email, credentials.password);
  return { credentials, user, tokens, auth: bearer(tokens.accessToken) };
};

export const makeAdmin = async (userId) => {
  await User.updateOne({ _id: userId }, { $set: { role: 'admin' } });
};

/** Minimal buffers whose first bytes are real PNG/JPEG signatures. */
// Tiny but real 16×12 images: scans decode and re-encode uploads before analysis.
const TINY_PNG =
  'iVBORw0KGgoAAAANSUhEUgAAABAAAAAMCAYAAABr5z2BAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAAGklEQVQokWM4EZXSQAlmGDWgYTQMUoZDGAAATfyEkFHOgUUAAAAASUVORK5CYII=';
const TINY_JPEG =
  '/9j/2wBDAAYEBQYFBAYGBQYHBwYIChAKCgkJChQODwwQFxQYGBcUFhYaHSUfGhsjHBYWICwgIyYnKSopGR8tMC0oMCUoKSj/2wBDAQcHBwoIChMKChMoGhYaKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCj/wAARCAAMABADASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAP/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAABQb/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIRAxEAPwCQA9fP/9k=';

export const pngBuffer = () => Buffer.from(TINY_PNG, 'base64');
export const jpegBuffer = () => Buffer.from(TINY_JPEG, 'base64');
/** Starts like a JPEG (passes the magic-byte check) but cannot be decoded. */
export const corruptJpegBuffer = () =>
  Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(64, 2)]);

export const expectError = (res, status, code) => {
  expect(res.status).toBe(status);
  expect(res.body.success).toBe(false);
  if (code) expect(res.body.error.code).toBe(code);
  expect(res.body.requestId).toBeTruthy();
};
