import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { reactionSchema } from "@/lib/validations/feed";
import { canViewPost, getSessionUserId, unauthorized } from "@/lib/api";

type Params = { params: Promise<{ id: string }> };

/**
 * POST /api/posts/[id]/like — toggle a reaction on a post.
 * Body `{}` toggles LIKE; body `{ "type": "LOVE" }` sets/changes the
 * reaction, and repeating the same type removes it. Exactly one reaction
 * per user per post is enforced (unique user+post).
 */
export async function POST(req: NextRequest, { params }: Params) {
  const viewerId = await getSessionUserId();
  if (!viewerId) return unauthorized();
  const { id } = await params;

  let body: unknown = {};
  try {
    body = await req.json();
  } catch {
    body = {};
  }
  const parsed = reactionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", issues: parsed.error.issues },
      { status: 400 },
    );
  }
  const type = parsed.data.type ?? "LIKE";

  const post = await db.post.findUnique({
    where: { id },
    include: {
      author: { select: { privacy: true } },
      group: { select: { privacy: true } },
    },
  });
  if (!post) return NextResponse.json({ error: "Post not found" }, { status: 404 });
  if (!(await canViewPost(viewerId, post))) {
    return NextResponse.json({ error: "Post not found" }, { status: 404 });
  }

  const existing = await db.reaction.findUnique({
    where: { userId_postId: { userId: viewerId, postId: id } },
  });

  if (existing) {
    if (existing.type === type) {
      await db.reaction.delete({ where: { id: existing.id } });
      return NextResponse.json({ reacted: false, type: null });
    }
    const updated = await db.reaction.update({
      where: { id: existing.id },
      data: { type },
    });
    return NextResponse.json({ reacted: true, type: updated.type });
  }

  await db.reaction.create({
    data: { userId: viewerId, postId: id, commentId: null, type },
  });
  if (post.authorId !== viewerId) {
    await db.notification.create({
      data: {
        userId: post.authorId,
        actorId: viewerId,
        type: "LIKE",
        entityId: id,
        entityType: "POST",
        message: `reacted ${type.toLowerCase()} to your post`,
      },
    });
  }
  return NextResponse.json({ reacted: true, type }, { status: 201 });
}
