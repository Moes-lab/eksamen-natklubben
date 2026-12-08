import "server-only";
import { hash, verify } from "@node-rs/argon2";

// Argon2id (research R-07). @node-rs/argon2 uses Argon2id by default; the parameters
// follow the OWASP Password Storage Cheat Sheet (19 MiB memory, 2 iterations, 1 lane).
const OPTIONS = { memoryCost: 19456, timeCost: 2, parallelism: 1 } as const;

export const PASSWORD_MIN_LENGTH = 12;
export const PASSWORD_MAX_LENGTH = 128;

export function hashPassword(password: string): Promise<string> {
  return hash(password, OPTIONS);
}

/** Verifies a password. A malformed hash counts as a wrong password. */
export async function verifyPassword(passwordHash: string, password: string): Promise<boolean> {
  try {
    return await verify(passwordHash, password);
  } catch {
    return false;
  }
}

// A fixed hash used to spend the same time on unknown usernames as on wrong passwords,
// so response times do not reveal which usernames exist.
let dummyHash: Promise<string> | undefined;
export async function verifyDummyPassword(password: string): Promise<void> {
  dummyHash ??= hashPassword("dummy-password-for-timing");
  await verifyPassword(await dummyHash, password);
}
