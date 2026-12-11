import { NextResponse } from "next/server";
import { getSessionUserId } from "@/lib/session";
import { rematchRoom } from "@/lib/games/service";
import { GameError } from "@/lib/games/errors";

/**
 * POST /api/games/rooms/[id]/rematch — from a FINISHED room, create a
 * fresh room with the same game and players (1v1 games start right away
 * with seats swapped; quiz waits for the host so more friends can join).
 * Idempotent: a second click returns the same rematch room.
 */
export async function POST(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const userId = await getSessionUserId();
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    const { id } = await params;
    const room = await rematchRoom(userId, id);
    return NextResponse.json({ room });
  } catch (error) {
    if (error instanceof GameError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("game rematch failed", error);
    return NextResponse.json({ error: "Could not create the rematch." }, { status: 500 });
  }
}
