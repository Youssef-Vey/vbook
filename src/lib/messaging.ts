import { db } from "@/lib/db";

/**
 * Shared messaging helpers (server-only: imports the Prisma client).
 * Pure helpers at the bottom are unit-tested in src/lib/notifications.test.ts.
 */

export type PublicUser = {
  id: string;
  name: string | null;
  username: string;
  avatarUrl: string | null;
};

export type MessageItem = {
  id: string;
  conversationId: string;
  senderId: string;
  sender: PublicUser;
  content: string | null;
  imageUrl: string | null;
  status: string;
  createdAt: string;
  deletedAt: string | null;
};

export type ConversationListItem = {
  id: string;
  updatedAt: string;
  otherUser: PublicUser | null;
  lastMessage: MessageItem | null;
  unreadCount: number;
  /** True when the other user heartbeated within the online window
   * (see isOnline in src/lib/presence.ts). */
  isOnline: boolean;
};

/** Never leak passwordHash — only these fields leave the API. */
export const publicUserSelect = {
  id: true,
  name: true,
  username: true,
  avatarUrl: true,
} as const;

export function serializeMessage(
  m: {
    id: string;
    conversationId: string;
    senderId: string;
    sender: PublicUser;
    content: string;
    imageUrl: string | null;
    status: string;
    createdAt: Date;
    deletedAt: Date | null;
  },
  viewerId?: string
): MessageItem {
  const deleted = m.deletedAt !== null;
  return {
    id: m.id,
    conversationId: m.conversationId,
    senderId: m.senderId,
    sender: m.sender,
    // Soft-deleted messages keep their row but hide their content.
    content: deleted ? null : m.content,
    imageUrl: deleted ? null : m.imageUrl,
    status: m.status,
    createdAt: m.createdAt.toISOString(),
    deletedAt: m.deletedAt ? m.deletedAt.toISOString() : null,
  };
}

/** True when either user has blocked the other (in either direction). */
export async function isBlockedBetween(
  userAId: string,
  userBId: string
): Promise<boolean> {
  const block = await db.block.findFirst({
    where: {
      OR: [
        { blockerId: userAId, blockedId: userBId },
        { blockerId: userBId, blockedId: userAId },
      ],
    },
    select: { id: true },
  });
  return block !== null;
}

/** True when userId is a member of the conversation. */
export async function isConversationMember(
  conversationId: string,
  userId: string
): Promise<boolean> {
  const member = await db.conversationMember.findUnique({
    where: { conversationId_userId: { conversationId, userId } },
    select: { id: true },
  });
  return member !== null;
}

/** The other participant of a 1:1 conversation (null for solo/group rows). */
export async function getOtherMember(
  conversationId: string,
  userId: string
): Promise<PublicUser | null> {
  const member = await db.conversationMember.findFirst({
    where: { conversationId, userId: { not: userId } },
    include: { user: { select: publicUserSelect } },
  });
  return member ? member.user : null;
}

/** Find the existing 1:1 conversation between two users, if any. */
export async function findConversationBetween(
  userAId: string,
  userBId: string
) {
  const candidate = await db.conversation.findFirst({
    where: {
      members: { some: { userId: userAId } },
      AND: { members: { some: { userId: userBId } } },
    },
    include: { members: { select: { userId: true } } },
  });
  // All VeeBook conversations are 1:1; guard against a group row matching.
  if (candidate && candidate.members.length === 2) return candidate;
  return null;
}

// ---------------------------------------------------------------------------
// Pure helpers (no DB) — unit-tested.
// ---------------------------------------------------------------------------

export type UnreadCountInput = {
  senderId: string;
  createdAt: Date;
  deletedAt: Date | null;
};

/**
 * Count messages from *other* users, sent after the viewer's lastReadAt,
 * excluding soft-deleted ones. This is the unread-count rule used by the
 * conversation list and by the socket "message:read" handler.
 */
export function countUnreadMessages(
  messages: UnreadCountInput[],
  viewerId: string,
  lastReadAt: Date | null
): number {
  return messages.filter(
    (m) =>
      m.senderId !== viewerId &&
      m.deletedAt === null &&
      (lastReadAt === null || m.createdAt > lastReadAt)
  ).length;
}
