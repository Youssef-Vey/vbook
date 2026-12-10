import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSessionUserId } from "@/lib/session";
import {
  isConversationMember,
  publicUserSelect,
} from "@/lib/messaging";

/**
 * GET /api/conversations/[id] — conversation detail + members.
 * Participant-only (403 otherwise).
 *
 * DELETE /api/conversations/[id] — leave the conversation. Removes my
 * membership; when nobody is left the conversation (and its messages,
 * via cascade) is deleted. Participant-only.
 */
export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const userId = await getSessionUserId();
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { id } = await params;
  if (!(await isConversationMember(id, userId))) {
    return NextResponse.json(
      { error: "Forbidden: not a participant" },
      { status: 403 }
    );
  }
  const conversation = await db.conversation.findUnique({
    where: { id },
    include: {
      members: {
        include: { user: { select: publicUserSelect } },
      },
    },
  });
  if (!conversation) {
    return NextResponse.json(
      { error: "Conversation not found" },
      { status: 404 }
    );
  }
  return NextResponse.json({
    conversation: {
      id: conversation.id,
      createdAt: conversation.createdAt.toISOString(),
      updatedAt: conversation.updatedAt.toISOString(),
      members: conversation.members.map((m) => ({
        user: m.user,
        lastReadAt: m.lastReadAt ? m.lastReadAt.toISOString() : null,
      })),
    },
  });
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
  if (!(await isConversationMember(id, userId))) {
    return NextResponse.json(
      { error: "Forbidden: not a participant" },
      { status: 403 }
    );
  }
  await db.conversationMember.delete({
    where: { conversationId_userId: { conversationId: id, userId } },
  });
  const remaining = await db.conversationMember.count({
    where: { conversationId: id },
  });
  if (remaining === 0) {
    await db.conversation.delete({ where: { id } });
  }
  return NextResponse.json({ ok: true });
}
