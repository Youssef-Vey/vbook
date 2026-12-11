import { NextResponse } from "next/server";
import { getSessionUserId } from "@/lib/session";
import { leaderboard } from "@/lib/games/service";

/** GET /api/games/leaderboard — top 20 by points + my points/rank. */
export async function GET() {
  const userId = await getSessionUserId();
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const data = await leaderboard(userId);
  return NextResponse.json(data);
}
