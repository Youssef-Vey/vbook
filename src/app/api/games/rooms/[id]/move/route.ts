import { NextResponse } from "next/server";
import { getSessionUserId } from "@/lib/session";
import { moveRoom } from "@/lib/games/service";
import { GameError } from "@/lib/games/errors";

/**
 * POST /api/games/rooms/[id]/move — make a move. Body is the action:
 * quiz { type: "answer", choice }, tic-tac-toe { type: "place", index }
 * or { type: "nextRound" }, connect 4 { type: "drop", column } or
 * { type: "nextRound" }, RPS { type: "pick", pick }.
 * All rules (turn order, legality, deadlines) are validated server-side.
 */
export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const userId = await getSessionUserId();
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    const { id } = await params;
    const action = await req.json().catch(() => null);
    const room = await moveRoom(userId, id, action);
    return NextResponse.json({ room });
  } catch (error) {
    if (error instanceof GameError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("game move failed", error);
    return NextResponse.json({ error: "Could not make that move." }, { status: 500 });
  }
}
