import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { groupPostSchema } from "@/lib/validations/groups";
import {
  cursorWhere,
  getSessionUserId,
  parsePagination,
  postInclude,
  serializePosts,
  unauthorized,
} from "@/lib/api";

type Params = { params: Promise<{ id: string }> };

/** GET /api/groups/[id]/posts — posts in a group (private groups: members only). */
export async function GET(req: NextRequest, { params }: Params) {
  const viewerId = await getSessionUserId();
  if (!viewerId) return unauthorized();
  const { id } = await params;

  const group = await db.group.findUnique({
    where: { id },
    select: { id: true, privacy: true },
  });
  if (!group) return NextResponse.json({ error: "Group not found" }, { status: 404 });

  const membership = await db.groupMember.findUnique({
    where: { groupId_userId: { groupId: id, userId: viewerId } },
    select: { id: true },
  });
  if (group.privacy === "PRIVATE" && !membership) {
    return NextResponse.json({ error: "Group not found" }, { status: 404 });
  }

  const { limit, cursor } = parsePagination(req.nextUrl.searchParams);
  const cursorCond = await cursorWhere(cursor, "post");

  const posts = await db.post.findMany({
    where: { groupId: id, ...(cursorCond ?? {}) },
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

/** POST /api/groups/[id]/posts — create a post in the group (members only). */
export async function POST(req: NextRequest, { params }: Params) {
  const viewerId = await getSessionUserId();
  if (!viewerId) return unauthorized();
  const { id } = await params;

  const group = await db.group.findUnique({
    where: { id },
    select: { id: true },
  });
  if (!group) return NextResponse.json({ error: "Group not found" }, { status: 404 });

  const membership = await db.groupMember.findUnique({
    where: { groupId_userId: { groupId: id, userId: viewerId } },
    select: { id: true },
  });
  if (!membership) {
    return NextResponse.json(
      { error: "You must be a member of this group to post in it" },
      { status: 403 },
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }
  const parsed = groupPostSchema.safeParse({ ...(body as object), groupId: id });
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", issues: parsed.error.issues },
      { status: 400 },
    );
  }
  const { content, linkUrl, media, isAnnouncement } = parsed.data;

  const post = await db.post.create({
    data: {
      authorId: viewerId,
      content,
      linkUrl: linkUrl ?? null,
      groupId: id,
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
