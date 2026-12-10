import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { canViewPost, getSessionUserId, unauthorized } from "@/lib/api";

type Params = { params: Promise<{ id: string }> };

/** POST /api/posts/[id]/save — toggle saving a post to your saved list. */
export async function POST(_req: NextRequest, { params }: Params) {
  const viewerId = await getSessionUserId();
  if (!viewerId) return unauthorized();
  const { id } = await params;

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

  const existing = await db.savedPost.findUnique({
    where: { userId_postId: { userId: viewerId, postId: id } },
  });
  if (existing) {
    await db.savedPost.delete({ where: { id: existing.id } });
    return NextResponse.json({ saved: false });
  }
  await db.savedPost.create({ data: { userId: viewerId, postId: id } });
  return NextResponse.json({ saved: true }, { status: 201 });
}
