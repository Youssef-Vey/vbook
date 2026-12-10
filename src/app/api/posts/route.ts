import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { createPostSchema } from "@/lib/validations/feed";
import {
  cursorWhere,
  feedVisibilityWhere,
  getSessionUserId,
  parsePagination,
  postInclude,
  serializePosts,
  unauthorized,
} from "@/lib/api";

/** GET /api/posts — the home feed: public + friends + own + group-member posts. */
export async function GET(req: NextRequest) {
  const viewerId = await getSessionUserId();
  if (!viewerId) return unauthorized();

  const { limit, cursor } = parsePagination(req.nextUrl.searchParams);
  const where = await feedVisibilityWhere(viewerId);
  const cursorCond = await cursorWhere(cursor, "post");

  const posts = await db.post.findMany({
    where: { AND: [where, ...(cursorCond ? [cursorCond] : [])] },
    include: postInclude,
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: limit + 1,
  });

  const hasMore = posts.length > limit;
  const page = hasMore ? posts.slice(0, limit) : posts;
  return NextResponse.json({
    posts: await serializePosts(page, viewerId),
    nextCursor: hasMore ? page[page.length - 1].id : null,
  });
}

/** POST /api/posts — create a post, optionally in a group, with media URLs. */
export async function POST(req: NextRequest) {
  const viewerId = await getSessionUserId();
  if (!viewerId) return unauthorized();

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }
  const parsed = createPostSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", issues: parsed.error.issues },
      { status: 400 },
    );
  }
  const { content, linkUrl, groupId, media, isAnnouncement } = parsed.data;

  if (groupId) {
    const membership = await db.groupMember.findUnique({
      where: { groupId_userId: { groupId, userId: viewerId } },
      select: { id: true },
    });
    if (!membership) {
      return NextResponse.json(
        { error: "You must be a member of this group to post in it" },
        { status: 403 },
      );
    }
  }

  const post = await db.post.create({
    data: {
      authorId: viewerId,
      content,
      linkUrl: linkUrl ?? null,
      groupId: groupId ?? null,
      isAnnouncement: isAnnouncement ?? false,
      media: media?.length
        ? { create: media.map((m) => ({ url: m.url, type: m.type, uploaderId: viewerId })) }
        : undefined,
    },
    include: postInclude,
  });

  return NextResponse.json(
    { post: (await serializePosts([post], viewerId))[0] },
    { status: 201 },
  );
}
