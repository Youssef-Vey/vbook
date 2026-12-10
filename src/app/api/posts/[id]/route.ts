import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { editPostSchema } from "@/lib/validations/feed";
import {
  canViewPost,
  getSessionUserId,
  postInclude,
  serializePosts,
  unauthorized,
} from "@/lib/api";

type Params = { params: Promise<{ id: string }> };

async function loadPost(id: string) {
  return db.post.findUnique({
    where: { id },
    include: {
      ...postInclude,
      author: { select: { id: true, name: true, username: true, avatarUrl: true, className: true, role: true, privacy: true } },
    },
  });
}

/** GET /api/posts/[id] — single post, if the viewer may see it. */
export async function GET(_req: NextRequest, { params }: Params) {
  const viewerId = await getSessionUserId();
  if (!viewerId) return unauthorized();
  const { id } = await params;

  const post = await loadPost(id);
  if (!post) return NextResponse.json({ error: "Post not found" }, { status: 404 });
  if (!(await canViewPost(viewerId, post))) {
    return NextResponse.json({ error: "Post not found" }, { status: 404 });
  }
  return NextResponse.json({ post: (await serializePosts([post], viewerId))[0] });
}

/** PATCH /api/posts/[id] — edit your own post. */
export async function PATCH(req: NextRequest, { params }: Params) {
  const viewerId = await getSessionUserId();
  if (!viewerId) return unauthorized();
  const { id } = await params;

  const post = await db.post.findUnique({ where: { id }, select: { id: true, authorId: true } });
  if (!post) return NextResponse.json({ error: "Post not found" }, { status: 404 });
  if (post.authorId !== viewerId) {
    return NextResponse.json({ error: "You can only edit your own posts" }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }
  const parsed = editPostSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", issues: parsed.error.issues },
      { status: 400 },
    );
  }

  const updated = await db.post.update({
    where: { id },
    data: {
      ...(parsed.data.content !== undefined ? { content: parsed.data.content } : {}),
      ...(parsed.data.linkUrl !== undefined ? { linkUrl: parsed.data.linkUrl } : {}),
    },
    include: postInclude,
  });
  return NextResponse.json({ post: (await serializePosts([updated], viewerId))[0] });
}

/** DELETE /api/posts/[id] — delete your own post, or any post if ADMIN. */
export async function DELETE(_req: NextRequest, { params }: Params) {
  const viewerId = await getSessionUserId();
  if (!viewerId) return unauthorized();
  const { id } = await params;

  const post = await db.post.findUnique({ where: { id }, select: { id: true, authorId: true } });
  if (!post) return NextResponse.json({ error: "Post not found" }, { status: 404 });

  const viewer = await db.user.findUnique({
    where: { id: viewerId },
    select: { role: true },
  });
  const isAdmin = viewer?.role === "ADMIN" || viewer?.role === "SUPER_ADMIN";
  if (post.authorId !== viewerId && !isAdmin) {
    return NextResponse.json({ error: "You can only delete your own posts" }, { status: 403 });
  }

  await db.post.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
