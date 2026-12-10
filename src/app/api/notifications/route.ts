import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSessionUserId } from "@/lib/session";
import {
  getNotifications,
  getUnreadCount,
  markAllAsRead,
} from "@/lib/notifications";
import { NotificationType } from "@prisma/client";

/**
 * GET /api/notifications — my notifications, newest first.
 * Query: ?cursor=<id>&limit= (default 20)&type=<NotificationType>.
 * Response: { notifications, nextCursor, unreadCount }.
 *
 * PATCH /api/notifications — mark all of my notifications as read.
 * Response: { ok: true, markedCount }.
 */
export async function GET(req: Request) {
  const userId = await getSessionUserId();
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const search = new URL(req.url).searchParams;
  const limit = Math.min(
    Math.max(Number(search.get("limit") ?? 20) || 20, 1),
    100
  );
  const cursor = search.get("cursor") ?? undefined;
  const typeParam = search.get("type");
  const type =
    typeParam && typeParam in NotificationType
      ? (typeParam as NotificationType)
      : undefined;

  const [page, unreadCount] = await Promise.all([
    getNotifications(userId, { cursor, limit, type }),
    getUnreadCount(userId),
  ]);
  return NextResponse.json({
    notifications: page.items.map((n) => ({
      ...n,
      createdAt: n.createdAt.toISOString(),
    })),
    nextCursor: page.nextCursor,
    unreadCount,
  });
}

export async function PATCH() {
  const userId = await getSessionUserId();
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const markedCount = await markAllAsRead(userId);
  return NextResponse.json({ ok: true, markedCount });
}
