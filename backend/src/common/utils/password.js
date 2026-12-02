import bcrypt from 'bcryptjs';
import { config } from '../../config/env.js';

let dummyHashPromise = null;
// Compared against when the account does not exist, so "unknown email" and "wrong password"
// take the same time and cannot be told apart by response timing.
const getDummyHash = () => {
  dummyHashPromise ??= bcrypt.hash('timing-equalizer-password', config.auth.bcryptRounds);
  return dummyHashPromise;
};

/** Async hashing: v1 used hashSync/compareSync, which block the event loop on every login. */
export const hashPassword = (plain) => bcrypt.hash(plain, config.auth.bcryptRounds);

export const verifyPassword = async (plain, hash) => {
  if (!hash) {
    await bcrypt.compare(plain, await getDummyHash());
    return false;
  }
  return bcrypt.compare(plain, hash);
};

/** True when the stored hash was made with fewer rounds than currently configured. */
export const needsRehash = (hash) => {
  try {
    return bcrypt.getRounds(hash) < config.auth.bcryptRounds;
  } catch {
    return false;
  }
};
