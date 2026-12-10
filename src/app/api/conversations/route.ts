import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSessionUserId } from "@/lib/session";
import { isOnline } from "@/lib/presence";
import { createConversationSchema } from "@/lib/validations/messaging";
import {
  countUnreadMessages,
  findConversationBetween,
  isBlockedBetween,
  publicUserSelect,
  serializeMessage,
  type ConversationListItem,
  type MessageItem,
} from "@/lib/messaging";

/**
 * GET /api/conversations — my conversations, newest activity first.
 * Each item carries the other participant, the last message, the
 * unread count (messages from the other user after my lastReadAt) and
 * `isOnline` for the other participant (polling-based presence: their
 * lastSeenAt within the last 2 minutes — see src/lib/presence.ts).
 * Only the Online/Offline boolean leaves the API, never the raw
 * lastSeenAt timestamp.
 * Query: ?limit= (default 20, max 100).
 *
 * POST /api/conversations — create (or return the existing) 1:1
 * conversation with `recipientId`. Rejects messaging yourself (400),
 * unknown users (404) and blocked users (403).
 */
export async function GET(req: Request) {
  const userId = await getSessionUserId();
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const limit = Math.min(
    Math.max(Number(new URL(req.url).searchParams.get("limit") ?? 20) || 20, 1),
    100
  );

  const memberships = await db.conversationMember.findMany({
    where: { userId },
    include: {
      conversation: {
        include: {
          members: {
            // lastSeenAt is needed only to compute the other user's
            // isOnline boolean; the raw timestamp never leaves the API.
            include: { user: { select: { ...publicUserSelect, lastSeenAt: true } } },
          },
          messages: {
            where: { deletedAt: null },
            orderBy: { createdAt: "desc" },
            take: 1,
            include: { sender: { select: publicUserSelect } },
          },
        },
      },
    },
    orderBy: { conversation: { updatedAt: "desc" } },
    take: limit,
  });

  const items: ConversationListItem[] = [];
  for (const m of memberships) {
    const conv = m.conversation;
    const other = conv.members.find((member) => member.userId !== userId);
    const last = conv.messages[0];
    const lastMessage: MessageItem | null = last
      ? serializeMessage(last)
      : null;
    // Unread = other-side messages after my lastReadAt. Count from the
    // message table (not the single last message) so the count is exact.
    const recent = await db.message.findMany({
      where: {
        conversationId: conv.id,
        senderId: { not: userId },
        deletedAt: null,
      },
      select: { senderId: true, createdAt: true, deletedAt: true },
    });
    items.push({
      id: conv.id,
      updatedAt: conv.updatedAt.toISOString(),
      otherUser: other ? other.user : null,
      lastMessage,
      unreadCount: countUnreadMessages(recent, userId, m.lastReadAt),
      isOnline: other ? isOnline(other.user.lastSeenAt) : false,
    });
  }

  return NextResponse.json({ conversations: items });
}

export async function POST(req: Request) {
  const userId = await getSessionUserId();
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const body: unknown = await req.json().catch(() => null);
  const parsed = createConversationSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid input", details: parsed.error.flatten() },
      { status: 400 }
    );
  }
  const { recipientId } = parsed.data;
  if (recipientId === userId) {
    return NextResponse.json(
      { error: "You cannot message yourself" },
      { status: 400 }
    );
  }
  const recipient = await db.user.findUnique({
    where: { id: recipientId },
    select: publicUserSelect,
  });
  if (!recipient) {
    return NextResponse.json({ error: "User not found" }, { status: 404 });
  }
  if (await isBlockedBetween(userId, recipientId)) {
    return NextResponse.json(
      { error: "Cannot message this user" },
      { status: 403 }
    );
  }

  const existing = await findConversationBetween(userId, recipientId);
  if (existing) {
    return NextResponse.json(
      { conversation: { id: existing.id, otherUser: recipient } },
      { status: 200 }
    );
  }

  const conversation = await db.conversation.create({
    data: {
      members: {
        create: [{ userId }, { userId: recipientId }],
      },
    },
  });
  return NextResponse.json(
    { conversation: { id: conversation.id, otherUser: recipient } },
    { status: 201 }
  );
}
