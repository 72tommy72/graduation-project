import { AppError } from '../../common/errors/AppError.js';
import { buildPageMeta, toSkip } from '../../common/utils/pagination.js';
import { Scan, SCAN_RESULTS } from '../scans/scan.model.js';
import { User } from '../users/user.model.js';

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const DAY_MS = 24 * 60 * 60 * 1000;

/** Replaces v1's public GET /auth (which returned every user with password hashes). */
export const listUsers = async ({ page, limit, search, confirmed, role }) => {
  const filter = {};
  if (typeof confirmed === 'boolean') filter.isConfirmed = confirmed;
  if (role) filter.role = role;
  if (search) {
    const pattern = new RegExp(escapeRegex(search), 'i');
    filter.$or = [{ email: pattern }, { userName: pattern }];
  }

  const [items, total] = await Promise.all([
    User.find(filter).sort({ createdAt: -1, _id: -1 }).skip(toSkip({ page, limit })).limit(limit).lean(),
    User.countDocuments(filter),
  ]);
  return { items, meta: buildPageMeta({ page, limit, total }) };
};

export const getUser = async (userId) => {
  const [user, scanCount] = await Promise.all([
    User.findById(userId).lean(),
    Scan.countDocuments({ user: userId }),
  ]);
  if (!user) throw AppError.notFound('User not found');
  return { user, scanCount };
};

/** Aggregate numbers only — no per-user health data leaves this endpoint. */
export const getStats = async () => {
  const since = new Date(Date.now() - 7 * DAY_MS);
  const [totalUsers, confirmedUsers, newUsers7d, totalScans, scans7d, byResult] = await Promise.all([
    User.countDocuments({}),
    User.countDocuments({ isConfirmed: true }),
    User.countDocuments({ createdAt: { $gte: since } }),
    Scan.countDocuments({}),
    Scan.countDocuments({ createdAt: { $gte: since } }),
    Scan.aggregate([{ $group: { _id: '$result', count: { $sum: 1 } } }]),
  ]);

  const results = Object.fromEntries(Object.values(SCAN_RESULTS).map((r) => [r, 0]));
  for (const row of byResult) if (row._id in results) results[row._id] = row.count;

  return {
    users: { total: totalUsers, confirmed: confirmedUsers, newLast7Days: newUsers7d },
    scans: { total: totalScans, last7Days: scans7d, byResult: results },
  };
};
