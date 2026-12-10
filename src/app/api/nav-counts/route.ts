import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSessionUserId } from "@/lib/session";
import { countUnreadMessages } from "@/lib/messaging";
import { getUnreadCount } from "@/lib/notifications";

/**
 * GET /api/nav-counts — badge counts for the header navigation
 * (desktop AppNav and mobile BottomNav).
 *
 * Response: { unreadMessages, pendingFriendRequests, unreadNotifications }
 *
 * Every count reuses the exact definition of the page it links to, so a
 * badge can never disagree with its page:
 * - unreadMessages: same rule as GET /api/conversations — messages from
 *   other users, not soft-deleted, sent after my per-conversation
 *   lastReadAt (see countUnreadMessages in src/lib/messaging.ts).
 * - pendingFriendRequests: same rule as GET /api/friends?type=received —
 *   FriendRequest rows where I am the receiver and status is PENDING.
 * - unreadNotifications: same rule as GET /api/notifications —
 *   getUnreadCount (Notification rows of mine with isRead false).
 *
 * There is intentionally no pendingGroupInvites: the app has no
 * group-invite concept — GroupMember has no invite/pending state, no API
 * creates invites, and no code ever creates a GROUP_INVITE notification
 * (the enum value exists but is unused). The Groups icon therefore has
 * no badge; group invites surface as unread notifications instead.
 */
export async function GET() {
  const userId = await getSessionUserId();
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const [memberships, pendingFriendRequests, unreadNotifications] =
    await Promise.all([
      db.conversationMember.findMany({
        where: { userId },
        select: { conversationId: true, lastReadAt: true },
      }),
      db.friendRequest.count({
        where: { receiverId: userId, status: "PENDING" },
      }),
      getUnreadCount(userId),
    ]);

  let unreadMessages = 0;
  if (memberships.length > 0) {
    const lastReadByConversation = new Map(
      memberships.map((m) => [m.conversationId, m.lastReadAt])
    );
    const messages = await db.message.findMany({
      where: {
        conversationId: {
          in: memberships.map((m) => m.conversationId),
        },
        senderId: { not: userId },
        deletedAt: null,
      },
      select: {
        conversationId: true,
        senderId: true,
        createdAt: true,
        deletedAt: true,
      },
    });
    const byConversation = new Map<string, typeof messages>();
    for (const m of messages) {
      const rows = byConversation.get(m.conversationId) ?? [];
      rows.push(m);
      byConversation.set(m.conversationId, rows);
    }
    for (const [conversationId, rows] of byConversation) {
      unreadMessages += countUnreadMessages(
        rows,
        userId,
        lastReadByConversation.get(conversationId) ?? null
      );
    }
  }

  return NextResponse.json({
    unreadMessages,
    pendingFriendRequests,
    unreadNotifications,
  });
}
