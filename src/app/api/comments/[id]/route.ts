import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { editCommentSchema } from "@/lib/validations/feed";
import { getSessionUserId, unauthorized } from "@/lib/api";

type Params = { params: Promise<{ id: string }> };

/** PATCH /api/comments/[id] — edit your own comment. */
export async function PATCH(req: NextRequest, { params }: Params) {
  const viewerId = await getSessionUserId();
  if (!viewerId) return unauthorized();
  const { id } = await params;

  const comment = await db.comment.findUnique({
    where: { id },
    select: { id: true, authorId: true },
  });
  if (!comment) return NextResponse.json({ error: "Comment not found" }, { status: 404 });
  if (comment.authorId !== viewerId) {
    return NextResponse.json({ error: "You can only edit your own comments" }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }
  const parsed = editCommentSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", issues: parsed.error.issues },
      { status: 400 },
    );
  }

  const updated = await db.comment.update({
    where: { id },
    data: { content: parsed.data.content },
    include: { author: { select: { id: true, name: true, username: true, avatarUrl: true, className: true, role: true } } },
  });
  return NextResponse.json({ comment: updated });
}

/** DELETE /api/comments/[id] — delete your own comment, or any if ADMIN. */
export async function DELETE(_req: NextRequest, { params }: Params) {
  const viewerId = await getSessionUserId();
  if (!viewerId) return unauthorized();
  const { id } = await params;

  const comment = await db.comment.findUnique({
    where: { id },
    select: { id: true, authorId: true },
  });
  if (!comment) return NextResponse.json({ error: "Comment not found" }, { status: 404 });

  const viewer = await db.user.findUnique({
    where: { id: viewerId },
    select: { role: true },
  });
  const isAdmin = viewer?.role === "ADMIN" || viewer?.role === "SUPER_ADMIN";
  if (comment.authorId !== viewerId && !isAdmin) {
    return NextResponse.json({ error: "You can only delete your own comments" }, { status: 403 });
  }

  await db.comment.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
