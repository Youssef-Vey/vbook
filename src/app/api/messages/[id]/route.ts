import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSessionUserId } from "@/lib/session";
import { emitToConversation } from "@/lib/socket";
import { isConversationMember, serializeMessage } from "@/lib/messaging";

/**
 * PATCH /api/messages/[id] — mark one message as read. Only a participant
 * who is not the sender can mark it read; also bumps my lastReadAt.
 * Emits `message:read` to the conversation room.
 *
 * DELETE /api/messages/[id] — soft-delete my own message (sets deletedAt;
 * the content is hidden by the serializer). Only the sender may delete.
 */
export async function PATCH(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const userId = await getSessionUserId();
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { id } = await params;
  const message = await db.message.findUnique({
    where: { id },
    select: { id: true, conversationId: true, senderId: true },
  });
  if (!message) {
    return NextResponse.json({ error: "Message not found" }, { status: 404 });
  }
  if (!(await isConversationMember(message.conversationId, userId))) {
    return NextResponse.json(
      { error: "Forbidden: not a participant" },
      { status: 403 }
    );
  }
  if (message.senderId === userId) {
    return NextResponse.json(
      { error: "You cannot mark your own message as read" },
      { status: 400 }
    );
  }
  const updated = await db.message.update({
    where: { id },
    data: { status: "READ" },
    include: {
      sender: {
        select: { id: true, name: true, username: true, avatarUrl: true },
      },
    },
  });
  await db.conversationMember.update({
    where: {
      conversationId_userId: { conversationId: message.conversationId, userId },
    },
    data: { lastReadAt: new Date() },
  });
  emitToConversation(message.conversationId, "message:read", {
    conversationId: message.conversationId,
    readerId: userId,
    messageId: id,
  });
  return NextResponse.json({ message: serializeMessage(updated) });
}

export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const userId = await getSessionUserId();
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { id } = await params;
  const message = await db.message.findUnique({
    where: { id },
    select: { id: true, conversationId: true, senderId: true },
  });
  if (!message) {
    return NextResponse.json({ error: "Message not found" }, { status: 404 });
  }
  if (message.senderId !== userId) {
    return NextResponse.json(
      { error: "Forbidden: only the sender can delete this message" },
      { status: 403 }
    );
  }
  const updated = await db.message.update({
    where: { id },
    data: { deletedAt: new Date() },
    include: {
      sender: {
        select: { id: true, name: true, username: true, avatarUrl: true },
      },
    },
  });
  emitToConversation(message.conversationId, "message:deleted", {
    conversationId: message.conversationId,
    messageId: id,
  });
  return NextResponse.json({ message: serializeMessage(updated) });
}
