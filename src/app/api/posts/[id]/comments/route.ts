import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { createCommentSchema } from "@/lib/validations/feed";
import {
  canViewPost,
  cursorWhere,
  getSessionUserId,
  parsePagination,
  publicUserSelect,
  unauthorized,
} from "@/lib/api";

type Params = { params: Promise<{ id: string }> };

const commentInclude = {
  author: { select: publicUserSelect },
  _count: { select: { reactions: true } },
} as const;

/** GET /api/posts/[id]/comments — top-level comments + their replies, paginated. */
export async function GET(req: NextRequest, { params }: Params) {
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

  const { limit, cursor } = parsePagination(req.nextUrl.searchParams);
  const cursorCond = await cursorWhere(cursor, "comment");

  const topLevel = await db.comment.findMany({
    where: {
      postId: id,
      parentId: null,
      ...(cursorCond ?? {}),
    },
    include: commentInclude,
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: limit + 1,
  });
  const hasMore = topLevel.length > limit;
  const page = hasMore ? topLevel.slice(0, limit) : topLevel;

  const replies =
    page.length > 0
      ? await db.comment.findMany({
          where: { parentId: { in: page.map((c) => c.id) } },
          include: commentInclude,
          orderBy: { createdAt: "asc" },
        })
      : [];

  const serialize = (c: (typeof page)[number]) => ({
    id: c.id,
    postId: c.postId,
    parentId: c.parentId,
    content: c.content,
    createdAt: c.createdAt.toISOString(),
    updatedAt: c.updatedAt.toISOString(),
    author: c.author,
    reactionCount: c._count.reactions,
  });

  return NextResponse.json({
    comments: page.map((c) => ({
      ...serialize(c),
      replies: replies.filter((r) => r.parentId === c.id).map(serialize),
    })),
    nextCursor: hasMore ? page[page.length - 1].id : null,
  });
}

/** POST /api/posts/[id]/comments — create a comment or a reply (parentId). */
export async function POST(req: NextRequest, { params }: Params) {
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

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }
  const parsed = createCommentSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", issues: parsed.error.issues },
      { status: 400 },
    );
  }

  let parent: { id: string; authorId: string; postId: string } | null = null;
  if (parsed.data.parentId) {
    parent = await db.comment.findUnique({
      where: { id: parsed.data.parentId },
      select: { id: true, authorId: true, postId: true },
    });
    if (!parent || parent.postId !== id) {
      return NextResponse.json({ error: "Parent comment not found on this post" }, { status: 400 });
    }
  }

  const comment = await db.comment.create({
    data: {
      postId: id,
      authorId: viewerId,
      parentId: parsed.data.parentId ?? null,
      content: parsed.data.content,
    },
    include: commentInclude,
  });

  // Notify the post author (COMMENT) and, for replies, the parent author (REPLY).
  const notifyTargets = new Map<string, "COMMENT" | "REPLY">();
  if (post.authorId !== viewerId) notifyTargets.set(post.authorId, "COMMENT");
  if (parent && parent.authorId !== viewerId && parent.authorId !== post.authorId) {
    notifyTargets.set(parent.authorId, "REPLY");
  }
  for (const [userId, type] of notifyTargets) {
    await db.notification.create({
      data: {
        userId,
        actorId: viewerId,
        type,
        entityId: comment.id,
        entityType: "COMMENT",
        message:
          type === "REPLY" ? "replied to your comment" : "commented on your post",
      },
    });
  }

  return NextResponse.json(
    {
      comment: {
        id: comment.id,
        postId: comment.postId,
        parentId: comment.parentId,
        content: comment.content,
        createdAt: comment.createdAt.toISOString(),
        updatedAt: comment.updatedAt.toISOString(),
        author: comment.author,
        reactionCount: comment._count.reactions,
        replies: [],
      },
    },
    { status: 201 },
  );
}
