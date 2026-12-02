/**
 * Grants or revokes the admin role. There is deliberately no API endpoint for this.
 *
 *   npm run admin:grant -- someone@example.com
 *   npm run admin:grant -- someone@example.com --revoke
 */
import { pathToFileURL } from 'node:url';
import mongoose from 'mongoose';
import { User } from '../src/modules/users/user.model.js';
import { ROLES } from '../src/modules/users/user.constants.js';

export const setAdminRole = async (email, { revoke = false } = {}) => {
  const normalized = String(email ?? '')
    .trim()
    .toLowerCase();
  if (!normalized) throw new Error('Usage: npm run admin:grant -- <email> [--revoke]');

  const user = await User.findOne({ email: normalized });
  if (!user) throw new Error(`No account found for ${normalized}`);
  if (!user.isConfirmed) throw new Error(`${normalized} has not confirmed their email yet`);

  const role = revoke ? ROLES.USER : ROLES.ADMIN;
  await User.updateOne({ _id: user._id }, { $set: { role } });
  return { email: user.email, role };
};

const main = async () => {
  const args = process.argv.slice(2);
  const email = args.find((a) => !a.startsWith('--'));
  const { config } = await import('../src/config/env.js');
  await mongoose.connect(config.mongo.uri, { autoIndex: false });
  try {
    const result = await setAdminRole(email, { revoke: args.includes('--revoke') });
    console.log(`${result.email} is now "${result.role}".`);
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
