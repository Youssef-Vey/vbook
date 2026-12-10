/**
 * Password hashing + login brute-force counters.
 *
 * Kept separate from src/lib/auth.ts on purpose: auth.ts imports NextAuth,
 * which cannot be loaded under Vitest (it imports `next/server`), so the
 * pure/testable pieces live here and auth.ts re-exports them.
 */
import argon2 from "argon2";

// ---------------------------------------------------------------------------
// Password hashing (Argon2id)
// ---------------------------------------------------------------------------

export async function hashPassword(password: string): Promise<string> {
  return argon2.hash(password, { type: argon2.argon2id });
}

export async function verifyPassword(
  hash: string,
  password: string,
): Promise<boolean> {
  try {
    return await argon2.verify(hash, password);
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------------------
// Brute-force protection (in-memory per email + audit log in auth.ts)
// ---------------------------------------------------------------------------

export const MAX_FAILED_LOGINS = 5;
export const FAILED_LOGIN_WINDOW_MS = 15 * 60 * 1000;

interface FailedLoginBucket {
  count: number;
  firstAt: number;
}

const failedLogins = new Map<string, FailedLoginBucket>();

/** True when `email` has hit 5 failed logins inside the 15-minute window. */
export function isLoginLocked(email: string): boolean {
  const bucket = failedLogins.get(email.toLowerCase());
  if (!bucket) return false;
  if (Date.now() - bucket.firstAt >= FAILED_LOGIN_WINDOW_MS) {
    failedLogins.delete(email.toLowerCase());
    return false;
  }
  return bucket.count >= MAX_FAILED_LOGINS;
}

/** Count one failed login for `email`; returns the new failure count. */
export function recordFailedLogin(email: string): number {
  const key = email.toLowerCase();
  const now = Date.now();
  const bucket = failedLogins.get(key);
  if (!bucket || now - bucket.firstAt >= FAILED_LOGIN_WINDOW_MS) {
    failedLogins.set(key, { count: 1, firstAt: now });
    return 1;
  }
  bucket.count += 1;
  return bucket.count;
}

/** Clear the failure counter for `email` (after a successful login). */
export function clearFailedLogins(email: string): void {
  failedLogins.delete(email.toLowerCase());
}

/** Test-only helper: clear all brute-force counters. */
export function resetFailedLogins(): void {
  failedLogins.clear();
}
