/**
 * Minimal in-memory rate limiter (sliding window, per key).
 *
 * Created by the admin phase because no src/lib/rate-limit.ts existed yet
 * (the auth phase was expected to own one — if it later adds its own, this
 * file's exports are the ones the admin routes use; deduplicate then).
 *
 * LIMITATION — this store lives in process memory: it works for a single
 * Node server, but does NOT share state across Vercel serverless instances
 * or restarts. For production multi-instance rate limiting use a shared
 * store (Upstash Redis, Postgres table) behind the same interface. Do not
 * use this as the only defence for auth endpoints — Auth.js + SameSite
 * cookies are the primary CSRF defence; this only slows brute force.
 */

export interface RateLimitResult {
  allowed: boolean;
  /** Requests left in the current window. */
  remaining: number;
  /** Epoch ms when the window resets. */
  resetAt: number;
  /** Total requests allowed per window. */
  limit: number;
}

interface Bucket {
  count: number;
  windowStart: number;
}

const buckets = new Map<string, Bucket>();

/**
 * Check (and consume) one request against a sliding window.
 * Pure in-memory; safe to call from any route handler.
 */
export function rateLimit(
  key: string,
  limit: number,
  windowMs: number
): RateLimitResult {
  const now = Date.now();
  const bucket = buckets.get(key);
  if (!bucket || now - bucket.windowStart >= windowMs) {
    buckets.set(key, { count: 1, windowStart: now });
    return { allowed: true, remaining: limit - 1, resetAt: now + windowMs, limit };
  }
  bucket.count += 1;
  if (bucket.count > limit) {
    return {
      allowed: false,
      remaining: 0,
      resetAt: bucket.windowStart + windowMs,
      limit,
    };
  }
  return {
    allowed: true,
    remaining: limit - bucket.count,
    resetAt: bucket.windowStart + windowMs,
    limit,
  };
}

/** Test-only helper: clear all buckets. */
export function resetRateLimits(): void {
  buckets.clear();
}

/** Preset for admin API routes: 120 requests / minute per admin user. */
export function adminRateLimit(adminUserId: string): RateLimitResult {
  return rateLimit(`admin:${adminUserId}`, 120, 60_000);
}

/** Preset for auth-adjacent endpoints (login, password reset): stricter. */
export function authRateLimit(identifier: string): RateLimitResult {
  return rateLimit(`auth:${identifier}`, 10, 60_000);
}

/** Headers to attach to a 429 response. */
export function rateLimitHeaders(result: RateLimitResult): Record<string, string> {
  return {
    "X-RateLimit-Limit": String(result.limit),
    "X-RateLimit-Remaining": String(result.remaining),
    "X-RateLimit-Reset": String(Math.ceil(result.resetAt / 1000)),
    ...(result.allowed ? {} : { "Retry-After": String(Math.max(1, Math.ceil((result.resetAt - Date.now()) / 1000))) }),
  };
}
