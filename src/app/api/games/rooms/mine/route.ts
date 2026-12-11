import { NextResponse } from "next/server";
import { getSessionUserId } from "@/lib/session";
import { myRooms } from "@/lib/games/service";

/** GET /api/games/rooms/mine — my waiting/playing rooms (hub list). */
export async function GET() {
  const userId = await getSessionUserId();
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const rooms = await myRooms(userId);
  return NextResponse.json({ rooms });
}
