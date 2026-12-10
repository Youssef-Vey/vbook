import { NextResponse } from "next/server";
import { getSessionUserId } from "@/lib/session";
import { deleteNotification, markAsRead } from "@/lib/notifications";

/**
 * PATCH /api/notifications/[id] — mark one notification as read.
 * DELETE /api/notifications/[id] — delete one notification.
 * Both are owner-only (404 when the notification isn't mine).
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
  const ok = await markAsRead(id, userId);
  if (!ok) {
    return NextResponse.json(
      { error: "Notification not found" },
      { status: 404 }
    );
  }
  return NextResponse.json({ ok: true });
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
  const ok = await deleteNotification(id, userId);
  if (!ok) {
    return NextResponse.json(
      { error: "Notification not found" },
      { status: 404 }
    );
  }
  return NextResponse.json({ ok: true });
}
