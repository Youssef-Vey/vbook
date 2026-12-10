/**
 * Polling-based presence (no Socket.IO dependency).
 *
 * The Socket.IO server does not run on Vercel, so socket-only presence
 * left everyone "Offline" forever. Instead, every signed-in page sends a
 * heartbeat (POST /api/presence) that stamps the user's `lastSeenAt`, and
 * "Online" is derived from that timestamp. Pure helpers are unit-tested
 * in src/lib/presence.test.ts.
 */

/** A user counts as Online when their last heartbeat is this recent. */
export const ONLINE_WINDOW_MS = 2 * 60 * 1000;

/** How often the client heartbeat fires (at most once per interval). */
export const HEARTBEAT_INTERVAL_MS = 30 * 1000;

/**
 * True when `lastSeenAt` is within the online window of `now`.
 * Null/undefined (never seen) is always offline. A timestamp slightly in
 * the future (clock skew) still counts as online.
 */
export function isOnline(
  lastSeenAt: Date | null | undefined,
  now: Date = new Date()
): boolean {
  if (!lastSeenAt) return false;
  return now.getTime() - lastSeenAt.getTime() <= ONLINE_WINDOW_MS;
}
