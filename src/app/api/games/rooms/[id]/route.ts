import { NextResponse } from "next/server";
import { getSessionUserId } from "@/lib/session";
import { getRoom } from "@/lib/games/service";
import { GameError } from "@/lib/games/errors";

/**
 * GET /api/games/rooms/[id] — full room state for polling (~1.8s).
 * Players only (403 otherwise). Reading also advances time-based phases
 * (quiz deadlines, RPS timeout) server-side, so the state is never stale.
 * Secrets are stripped: no quiz correct answer before the reveal, no
 * opponent RPS pick before both have picked.
 */
export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const userId = await getSessionUserId();
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    const { id } = await params;
    const room = await getRoom(userId, id);
    return NextResponse.json({ room });
  } catch (error) {
    if (error instanceof GameError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("get game room failed", error);
    return NextResponse.json({ error: "Could not load the room." }, { status: 500 });
  }
}
