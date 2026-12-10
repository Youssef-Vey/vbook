import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getFriendIds } from "@/lib/friends";
import { getSessionUserId, parsePagination, publicUserSelect, unauthorized } from "@/lib/api";

/**
 * GET /api/friends/suggestions — people you may know.
 * Same class first, then friends-of-friends; excludes yourself, existing
 * friends, anyone with a pending request either way, and blocked users.
 */
export async function GET(req: NextRequest) {
  const viewerId = await getSessionUserId();
  if (!viewerId) return unauthorized();
  const { limit } = parsePagination(req.nextUrl.searchParams);

  const viewer = await db.user.findUnique({
    where: { id: viewerId },
    select: { className: true },
  });
  const friendIds = await getFriendIds(db, viewerId);

  const [blocks, pending] = await Promise.all([
    db.block.findMany({
      where: { OR: [{ blockerId: viewerId }, { blockedId: viewerId }] },
      select: { blockerId: true, blockedId: true },
    }),
    db.friendRequest.findMany({
      where: {
        status: "PENDING",
        OR: [{ senderId: viewerId }, { receiverId: viewerId }],
      },
      select: { senderId: true, receiverId: true },
    }),
  ]);

  const excluded = new Set<string>([viewerId, ...friendIds]);
  for (const b of blocks) {
    excluded.add(b.blockerId === viewerId ? b.blockedId : b.blockerId);
  }
  for (const r of pending) {
    excluded.add(r.senderId === viewerId ? r.receiverId : r.senderId);
  }

  // Friends of friends.
  const fofRows =
    friendIds.length > 0
      ? await db.friendship.findMany({
          where: { status: "ACCEPTED", OR: [{ userId: { in: friendIds } }, { friendId: { in: friendIds } }] },
          select: { userId: true, friendId: true },
        })
      : [];
  const fofIds = new Set<string>();
  for (const r of fofRows) {
    const other = friendIds.includes(r.userId) ? r.friendId : r.userId;
    if (!excluded.has(other)) fofIds.add(other);
  }

  // Same-class classmates.
  const classmates = viewer?.className
    ? await db.user.findMany({
        where: {
          className: viewer.className,
          id: { notIn: [...excluded] },
          status: "ACTIVE",
        },
        select: publicUserSelect,
        take: limit,
      })
    : [];

  const classmateIds = new Set(classmates.map((c) => c.id));
  const fof = await db.user.findMany({
    where: {
      id: { in: [...fofIds].filter((id) => !classmateIds.has(id)) },
      status: "ACTIVE",
    },
    select: publicUserSelect,
    take: limit,
  });

  // Same class first, then friends-of-friends.
  return NextResponse.json({
    suggestions: [...classmates, ...fof].slice(0, limit),
  });
}
