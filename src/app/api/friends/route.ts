import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSessionUserId, parsePagination, publicUserSelect, unauthorized } from "@/lib/api";

/**
 * GET /api/friends — friends list and request inbox.
 * `?type=friends` (default): accepted friends.
 * `?type=received`: pending requests sent to me.
 * `?type=sent`: pending requests I sent.
 * `?type=pending`: received + sent.
 */
export async function GET(req: NextRequest) {
  const viewerId = await getSessionUserId();
  if (!viewerId) return unauthorized();

  const type = req.nextUrl.searchParams.get("type") ?? "friends";
  const { limit } = parsePagination(req.nextUrl.searchParams);

  if (type === "friends") {
    const rows = await db.friendship.findMany({
      where: {
        status: "ACCEPTED",
        OR: [{ userId: viewerId }, { friendId: viewerId }],
      },
      include: {
        user: { select: publicUserSelect },
        friend: { select: publicUserSelect },
      },
      orderBy: { createdAt: "desc" },
      take: limit,
    });
    return NextResponse.json({
      friends: rows.map((r) => (r.userId === viewerId ? r.friend : r.user)),
    });
  }

  if (type === "received" || type === "sent" || type === "pending") {
    const where =
      type === "received"
        ? { receiverId: viewerId, status: "PENDING" as const }
        : type === "sent"
          ? { senderId: viewerId, status: "PENDING" as const }
          : {
              status: "PENDING" as const,
              OR: [{ receiverId: viewerId }, { senderId: viewerId }],
            };
    const rows = await db.friendRequest.findMany({
      where,
      include: {
        sender: { select: publicUserSelect },
        receiver: { select: publicUserSelect },
      },
      orderBy: { createdAt: "desc" },
      take: limit,
    });
    return NextResponse.json({
      requests: rows.map((r) => ({
        id: r.id,
        status: r.status,
        createdAt: r.createdAt.toISOString(),
        sender: r.sender,
        receiver: r.receiver,
      })),
    });
  }

  return NextResponse.json(
    { error: "Invalid type. Use friends, received, sent or pending." },
    { status: 400 },
  );
}
