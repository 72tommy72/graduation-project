import { describe, expect, it } from 'vitest';
import {
  api,
  createLoggedInUser,
  expectError,
  login,
  makeAdmin,
  registerUser,
  useTestDatabase,
} from '../helpers.js';
import { Scan } from '../../src/modules/scans/scan.model.js';

useTestDatabase();

const createAdmin = async () => {
  const admin = await createLoggedInUser({ userName: 'Admin User' });
  await makeAdmin(admin.user.id);
  return admin;
};

describe('admin endpoints', () => {
  it('are closed to anonymous users and regular users', async () => {
    const regular = await createLoggedInUser();
    expectError(await api().get('/api/v2/admin/users'), 401);
    expectError(await api().get('/api/v2/admin/users').set(regular.auth), 403, 'FORBIDDEN');
    expectError(await api().get('/api/v2/admin/stats').set(regular.auth), 403, 'FORBIDDEN');
  });

  it('lists users with pagination, search and filters, without secrets or health data', async () => {
    const admin = await createAdmin();
    await createLoggedInUser({ userName: 'Sara Ali' });
    await registerUser({ userName: 'Pending Person' });

    const all = await api().get('/api/v2/admin/users?limit=2').set(admin.auth).expect(200);
    expect(all.body.meta).toMatchObject({ total: 3, totalPages: 2, hasNextPage: true });
    const raw = JSON.stringify(all.body);
    expect(raw).not.toMatch(/password|TokenHash|healthProfile"|weight/);

    const search = await api().get('/api/v2/admin/users?search=sara').set(admin.auth).expect(200);
    expect(search.body.data.users.map((u) => u.userName)).toEqual(['Sara Ali']);

    const pending = await api().get('/api/v2/admin/users?confirmed=false').set(admin.auth).expect(200);
    expect(pending.body.data.users.map((u) => u.userName)).toEqual(['Pending Person']);

    const regex = await api().get('/api/v2/admin/users?search=.*').set(admin.auth).expect(200);
    expect(regex.body.meta.total).toBe(0);
  });

  it('shows one user with their scan count', async () => {
    const admin = await createAdmin();
    const other = await createLoggedInUser();
    await Scan.create({ user: other.user.id, result: 'anemia', isAnemic: true });
    const res = await api().get(`/api/v2/admin/users/${other.user.id}`).set(admin.auth).expect(200);
    expect(res.body.data.scanCount).toBe(1);
    expectError(await api().get('/api/v2/admin/users/66f2a1c4e4b0a1b2c3d4e5f6').set(admin.auth), 404);
  });

  it('returns aggregate stats', async () => {
    const admin = await createAdmin();
    await Scan.insertMany([
      { user: admin.user.id, result: 'anemia', isAnemic: true },
      { user: admin.user.id, result: 'anemia', isAnemic: true },
      { user: admin.user.id, result: 'inconclusive', isAnemic: null },
    ]);
    const res = await api().get('/api/v2/admin/stats').set(admin.auth).expect(200);
    expect(res.body.data).toEqual({
      users: { total: 1, confirmed: 1, newLast7Days: 1 },
      scans: { total: 3, last7Days: 3, byResult: { anemia: 2, non_anemia: 0, inconclusive: 1 } },
    });
  });

  it('reads the role from the database on every request, not from the token', async () => {
    const user = await createLoggedInUser();
    await makeAdmin(user.user.id);
    await api().get('/api/v2/admin/stats').set(user.auth).expect(200);
    const fresh = await login(user.credentials.email);
    expect(fresh.user.role).toBe('admin');
  });
});
