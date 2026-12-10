import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSessionUserId } from "@/lib/session";
import { sendMessageSchema } from "@/lib/validations/messaging";
import { createNotification } from "@/lib/notifications";
import { emitToConversation } from "@/lib/socket";
import {
  getOtherMember,
  isBlockedBetween,
  isConversationMember,
  publicUserSelect,
  serializeMessage,
} from "@/lib/messaging";

/**
 * GET /api/conversations/[id]/messages — paginated history, newest first
 * within the page but returned oldest-first for rendering. Participant-only.
 * Query: ?cursor=<message id>&limit= (default 50, max 100).
 * Response: { messages, nextCursor } — nextCursor fetches older messages.
 *
 * POST /api/conversations/[id]/messages — send a message. Participant-only,
 * blocked check in both directions. Creates the Message, bumps the
 * conversation's updatedAt, creates a MESSAGE notification for the other
 * member and emits `message:new` to the conversation room (no-op without
 * a live socket server).
 *
 * PATCH /api/conversations/[id]/messages — mark all messages from the
 * other member as READ and update my lastReadAt (read receipts).
 */
export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const userId = await getSessionUserId();
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { id: conversationId } = await params;
  if (!(await isConversationMember(conversationId, userId))) {
    return NextResponse.json(
      { error: "Forbidden: not a participant" },
      { status: 403 }
    );
  }
  const search = new URL(req.url).searchParams;
  const limit = Math.min(
    Math.max(Number(search.get("limit") ?? 50) || 50, 1),
    100
  );
  const cursor = search.get("cursor") ?? undefined;

  const rows = await db.message.findMany({
    where: { conversationId },
    include: { sender: { select: publicUserSelect } },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: limit + 1,
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
  });
  const hasMore = rows.length > limit;
  const page = hasMore ? rows.slice(0, limit) : rows;
  return NextResponse.json({
    messages: page
      .slice()
      .reverse()
      .map((m) => serializeMessage(m)),
    nextCursor: hasMore ? page[page.length - 1].id : null,
  });
}

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const userId = await getSessionUserId();
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { id: conversationId } = await params;
  if (!(await isConversationMember(conversationId, userId))) {
    return NextResponse.json(
      { error: "Forbidden: not a participant" },
      { status: 403 }
    );
  }
  const body: unknown = await req.json().catch(() => null);
  const parsed = sendMessageSchema.safeParse({
    ...(typeof body === "object" && body !== null ? body : {}),
    conversationId,
  });
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid input", details: parsed.error.flatten() },
      { status: 400 }
    );
  }
  const other = await getOtherMember(conversationId, userId);
  if (other && (await isBlockedBetween(userId, other.id))) {
    return NextResponse.json(
      { error: "Cannot message this user" },
      { status: 403 }
    );
  }

  const sender = await db.user.findUnique({
    where: { id: userId },
    select: publicUserSelect,
  });
  const message = await db.message.create({
    data: {
      conversationId,
      senderId: userId,
      content: parsed.data.content ?? "",
      imageUrl: parsed.data.imageUrl ?? null,
    },
    include: { sender: { select: publicUserSelect } },
  });
  await db.conversation.update({
    where: { id: conversationId },
    data: { updatedAt: new Date() },
  });

  const wireMessage = serializeMessage(message);
  emitToConversation(conversationId, "message:new", wireMessage);
  if (other) {
    await createNotification({
      userId: other.id,
      actorId: userId,
      type: "MESSAGE",
      entityId: message.id,
      entityType: "Message",
      message: `${sender?.name ?? sender?.username ?? "Someone"} sent you a message`,
    });
  }
  return NextResponse.json({ message: wireMessage }, { status: 201 });
}

export async function PATCH(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const userId = await getSessionUserId();
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { id: conversationId } = await params;
  if (!(await isConversationMember(conversationId, userId))) {
    return NextResponse.json(
      { error: "Forbidden: not a participant" },
      { status: 403 }
    );
  }
  await db.message.updateMany({
    where: {
      conversationId,
      senderId: { not: userId },
      status: { not: "READ" },
      deletedAt: null,
    },
    data: { status: "READ" },
  });
  await db.conversationMember.update({
    where: { conversationId_userId: { conversationId, userId } },
    data: { lastReadAt: new Date() },
  });
  emitToConversation(conversationId, "message:read", {
    conversationId,
    readerId: userId,
  });
  return NextResponse.json({ ok: true });
}
