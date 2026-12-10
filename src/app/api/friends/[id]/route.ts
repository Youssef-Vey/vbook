import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSessionUserId, unauthorized } from "@/lib/api";

type Params = { params: Promise<{ id: string }> };

/** DELETE /api/friends/[id] — remove a friend (both Friendship rows). */
export async function DELETE(_req: NextRequest, { params }: Params) {
  const viewerId = await getSessionUserId();
  if (!viewerId) return unauthorized();
  const { id: friendId } = await params;

  const friendship = await db.friendship.findFirst({
    where: {
      status: "ACCEPTED",
      OR: [
        { userId: viewerId, friendId },
        { userId: friendId, friendId: viewerId },
      ],
    },
    select: { id: true },
  });
  if (!friendship) {
    return NextResponse.json({ error: "Not friends with this user" }, { status: 404 });
  }

  await db.friendship.deleteMany({
    where: {
      OR: [
        { userId: viewerId, friendId },
        { userId: friendId, friendId: viewerId },
      ],
    },
  });
  return NextResponse.json({ ok: true });
}
