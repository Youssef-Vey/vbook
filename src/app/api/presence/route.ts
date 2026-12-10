import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSessionUserId } from "@/lib/session";

/**
 * POST /api/presence — activity heartbeat for polling-based presence.
 *
 * Stamps only the signed-in user's `lastSeenAt` to now. The client calls
 * this at most once every 30s (see PresenceHeartbeat), so it is a single
 * indexed primary-key update — cheap and safe to call often. Presence is
 * best-effort: a failure to write never blocks the caller.
 *
 * Response: { ok: true } (401 when logged out).
 */
export async function POST() {
  const userId = await getSessionUserId();
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    await db.user.update({
      where: { id: userId },
      data: { lastSeenAt: new Date() },
    });
  } catch {
    // Best-effort: a stale/missing row must not break the heartbeat.
  }
  return NextResponse.json({ ok: true });
}
