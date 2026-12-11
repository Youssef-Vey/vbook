import { NextResponse } from "next/server";
import { getSessionUserId } from "@/lib/session";
import { startRoom } from "@/lib/games/service";
import { GameError } from "@/lib/games/errors";

/** POST /api/games/rooms/[id]/start — host starts the game. */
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
    const room = await startRoom(userId, id);
    return NextResponse.json({ room });
  } catch (error) {
    if (error instanceof GameError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("start game room failed", error);
    return NextResponse.json({ error: "Could not start the game." }, { status: 500 });
  }
}
