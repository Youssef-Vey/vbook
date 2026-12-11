import { NextResponse } from "next/server";
import { getSessionUserId } from "@/lib/session";
import { joinRoom } from "@/lib/games/service";
import { GameError } from "@/lib/games/errors";

/**
 * POST /api/games/rooms/join — join a WAITING room by its 6-char code.
 * Body: { code: string }. Already-joined players get the room back.
 */
export async function POST(req: Request) {
  const userId = await getSessionUserId();
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    const body = (await req.json().catch(() => ({}))) as { code?: unknown };
    const room = await joinRoom(userId, body.code);
    return NextResponse.json({ room });
  } catch (error) {
    if (error instanceof GameError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("join game room failed", error);
    return NextResponse.json({ error: "Could not join the room." }, { status: 500 });
  }
}
