import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSessionUserId } from "@/lib/session";
import { blockUserSchema } from "@/lib/validations/messaging";
import { publicUserSelect } from "@/lib/messaging";

/**
 * GET /api/blocks — users I have blocked (with their public profile).
 *
 * POST /api/blocks — block a user. Also removes any friendship and any
 * pending friend requests between us in both directions, so a blocked
 * user stops appearing as a friend. Blocking yourself or an unknown user
 * is rejected; blocking an already-blocked user returns the existing row.
 */
export async function GET() {
  const userId = await getSessionUserId();
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const blocks = await db.block.findMany({
    where: { blockerId: userId },
    include: { blocked: { select: publicUserSelect } },
    orderBy: { createdAt: "desc" },
  });
  return NextResponse.json({
    blocks: blocks.map((b) => ({
      id: b.id,
      blockedId: b.blockedId,
      blocked: b.blocked,
      createdAt: b.createdAt.toISOString(),
    })),
  });
}

export async function POST(req: Request) {
  const userId = await getSessionUserId();
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const body: unknown = await req.json().catch(() => null);
  const parsed = blockUserSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid input", details: parsed.error.flatten() },
      { status: 400 }
    );
  }
  const { userId: blockedId } = parsed.data;
  if (blockedId === userId) {
    return NextResponse.json(
      { error: "You cannot block yourself" },
      { status: 400 }
    );
  }
  const target = await db.user.findUnique({
    where: { id: blockedId },
    select: publicUserSelect,
  });
  if (!target) {
    return NextResponse.json({ error: "User not found" }, { status: 404 });
  }

  const existing = await db.block.findUnique({
    where: { blockerId_blockedId: { blockerId: userId, blockedId } },
  });
  if (existing) {
    return NextResponse.json(
      {
        block: {
          id: existing.id,
          blockedId,
          blocked: target,
          createdAt: existing.createdAt.toISOString(),
        },
      },
      { status: 200 }
    );
  }

  const block = await db.$transaction(async (tx) => {
    const created = await tx.block.create({
      data: { blockerId: userId, blockedId },
    });
    // A block ends the friendship (both directions) and any pending
    // friend requests, so the blocked user cannot reappear as a friend.
    await tx.friendship.deleteMany({
      where: {
        OR: [
          { userId, friendId: blockedId },
          { userId: blockedId, friendId: userId },
        ],
      },
    });
    await tx.friendRequest.deleteMany({
      where: {
        OR: [
          { senderId: userId, receiverId: blockedId },
          { senderId: blockedId, receiverId: userId },
        ],
      },
    });
    return created;
  });

  return NextResponse.json(
    {
      block: {
        id: block.id,
        blockedId,
        blocked: target,
        createdAt: block.createdAt.toISOString(),
      },
    },
    { status: 201 }
  );
}
