import crypto from "node:crypto";

/**
 * The stored password format (salt:scrypt-hash). Kept free of Next.js imports
 * so one-off scripts (such as the migration loader) can create accounts.
 * auth.ts re-exports it and verifies against the same format.
 */
export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}
