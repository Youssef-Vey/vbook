import { NextResponse } from "next/server";
import { getSessionUserId } from "@/lib/session";
import { createRoom } from "@/lib/games/service";
import { GameError } from "@/lib/games/errors";

/**
 * POST /api/games/rooms — create a game room.
 * Body: { game: "QUIZ" | "TIC_TAC_TOE" | "CONNECT_FOUR" |
 *         "ROCK_PAPER_SCISSORS", language?: "ar" | "fr" | "en" }
 * `language` only applies to Quiz Battle (host's choice, default Arabic).
 * The creator is the host (seat 0); the room starts WAITING.
 */
export async function POST(req: Request) {
  const userId = await getSessionUserId();
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    const body = (await req.json().catch(() => ({}))) as {
      game?: unknown;
      language?: unknown;
    };
    const room = await createRoom(userId, body.game, body.language);
    return NextResponse.json({ room }, { status: 201 });
  } catch (error) {
    if (error instanceof GameError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("create game room failed", error);
    return NextResponse.json({ error: "Could not create the room." }, { status: 500 });
  }
}
