import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSessionUserId } from "@/lib/session";
import { reportMessageSchema } from "@/lib/validations/messaging";
import { isConversationMember } from "@/lib/messaging";

/**
 * POST /api/messages/[id]/report — report a message for moderation.
 * Participant-only. Creates a Report (targetType MESSAGE, status PENDING)
 * for admins to review. Duplicate reports by the same user for the same
 * message are rejected (409).
 */
export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const userId = await getSessionUserId();
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { id } = await params;
  const message = await db.message.findUnique({
    where: { id },
    select: { id: true, conversationId: true },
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
  const body: unknown = await req.json().catch(() => null);
  const parsed = reportMessageSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid input", details: parsed.error.flatten() },
      { status: 400 }
    );
  }
  const existing = await db.report.findFirst({
    where: { reporterId: userId, targetType: "MESSAGE", targetId: id },
    select: { id: true },
  });
  if (existing) {
    return NextResponse.json(
      { error: "You have already reported this message" },
      { status: 409 }
    );
  }
  const report = await db.report.create({
    data: {
      reporterId: userId,
      targetType: "MESSAGE",
      targetId: id,
      messageId: id,
      reason: parsed.data.reason,
    },
  });
  return NextResponse.json(
    { report: { id: report.id, status: report.status } },
    { status: 201 }
  );
}
