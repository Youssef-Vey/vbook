import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import {
  cursorWhere,
  feedVisibilityWhere,
  getSessionUserId,
  parsePagination,
  postInclude,
  publicUserSelect,
  serializePosts,
  unauthorized,
} from "@/lib/api";

/**
 * GET /api/search?q=&type=users|posts|groups|classes&limit=&cursor=
 * - users: name / username match (public fields only, never passwordHash).
 * - posts: content match, restricted to posts the viewer may see.
 * - groups: name match (public groups + groups the viewer belongs to).
 * - classes: distinct className values matching q, with member counts.
 * Posts use cursor pagination; the other types use limit only.
 */
export async function GET(req: NextRequest) {
  const viewerId = await getSessionUserId();
  if (!viewerId) return unauthorized();

  const params = req.nextUrl.searchParams;
  const q = (params.get("q") ?? "").trim();
  const type = params.get("type") ?? "users";
  const { limit, cursor } = parsePagination(params);

  if (q.length < 1) {
    return NextResponse.json({ error: "Query parameter q is required" }, { status: 400 });
  }

  if (type === "users") {
    const users = await db.user.findMany({
      where: {
        status: "ACTIVE",
        OR: [
          { name: { contains: q, mode: "insensitive" } },
          { username: { contains: q, mode: "insensitive" } },
        ],
      },
      select: publicUserSelect,
      orderBy: { username: "asc" },
      take: limit,
    });
    return NextResponse.json({ users });
  }

  if (type === "posts") {
    const visibility = await feedVisibilityWhere(viewerId);
    const cursorCond = await cursorWhere(cursor, "post");
    const posts = await db.post.findMany({
      where: {
        AND: [
          visibility,
          { content: { contains: q, mode: "insensitive" } },
          ...(cursorCond ? [cursorCond] : []),
        ],
      },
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

  if (type === "groups") {
    const groups = await db.group.findMany({
      where: {
        name: { contains: q, mode: "insensitive" },
        OR: [
          { privacy: "PUBLIC" },
          { members: { some: { userId: viewerId } } },
        ],
      },
      select: {
        id: true,
        name: true,
        description: true,
        privacy: true,
        coverUrl: true,
        _count: { select: { members: true, posts: true } },
      },
      orderBy: { name: "asc" },
      take: limit,
    });
    const memberships = await db.groupMember.findMany({
      where: { userId: viewerId, groupId: { in: groups.map((g) => g.id) } },
      select: { groupId: true, role: true },
    });
    const byGroup = new Map(memberships.map((m) => [m.groupId, m.role]));
    return NextResponse.json({
      groups: groups.map((g) => ({
        ...g,
        memberCount: g._count.members,
        postCount: g._count.posts,
        myRole: byGroup.get(g.id) ?? null,
      })),
    });
  }

  if (type === "classes") {
    const rows = await db.user.groupBy({
      by: ["className"],
      where: {
        status: "ACTIVE",
        className: { contains: q, mode: "insensitive", not: null },
      },
      _count: { _all: true },
      orderBy: { className: "asc" },
      take: limit,
    });
    return NextResponse.json({
      classes: rows
        .filter((r) => r.className)
        .map((r) => ({ className: r.className as string, memberCount: r._count._all })),
    });
  }

  return NextResponse.json(
    { error: "Invalid type. Use users, posts, groups or classes." },
    { status: 400 },
  );
}
