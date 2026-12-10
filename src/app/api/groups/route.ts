import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { createGroupSchema } from "@/lib/validations/groups";
import { getSessionUserId, parsePagination, publicUserSelect, unauthorized } from "@/lib/api";

const groupSelect = {
  id: true,
  name: true,
  description: true,
  privacy: true,
  coverUrl: true,
  creatorId: true,
  createdAt: true,
  updatedAt: true,
  creator: { select: publicUserSelect },
  _count: { select: { members: true, posts: true } },
} as const;

/**
 * GET /api/groups — list groups.
 * `?mine=true`: only groups I am a member of. Otherwise public groups plus
 * private groups I belong to.
 */
export async function GET(req: NextRequest) {
  const viewerId = await getSessionUserId();
  if (!viewerId) return unauthorized();
  const { limit } = parsePagination(req.nextUrl.searchParams);
  const mine = req.nextUrl.searchParams.get("mine") === "true";
  const q = req.nextUrl.searchParams.get("q")?.trim();

  const groups = await db.group.findMany({
    where: {
      ...(mine ? { members: { some: { userId: viewerId } } } : {
        OR: [
          { privacy: "PUBLIC" },
          { members: { some: { userId: viewerId } } },
        ],
      }),
      ...(q ? { name: { contains: q, mode: "insensitive" } } : {}),
    },
    select: groupSelect,
    orderBy: { createdAt: "desc" },
    take: limit,
  });

  // Annotate membership so the UI can show Join / Joined.
  const memberships = await db.groupMember.findMany({
    where: { userId: viewerId, groupId: { in: groups.map((g) => g.id) } },
    select: { groupId: true, role: true },
  });
  const membershipByGroup = new Map(memberships.map((m) => [m.groupId, m.role]));

  return NextResponse.json({
    groups: groups.map((g) => ({
      ...g,
      createdAt: g.createdAt.toISOString(),
      updatedAt: g.updatedAt.toISOString(),
      memberCount: g._count.members,
      postCount: g._count.posts,
      myRole: membershipByGroup.get(g.id) ?? null,
    })),
  });
}

/** POST /api/groups — create a group; the creator becomes an ADMIN member. */
export async function POST(req: NextRequest) {
  const viewerId = await getSessionUserId();
  if (!viewerId) return unauthorized();

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }
  const parsed = createGroupSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", issues: parsed.error.issues },
      { status: 400 },
    );
  }

  const group = await db.group.create({
    data: {
      name: parsed.data.name,
      description: parsed.data.description ?? null,
      privacy: parsed.data.privacy,
      coverUrl: parsed.data.coverUrl ?? null,
      creatorId: viewerId,
      members: { create: { userId: viewerId, role: "ADMIN" } },
    },
    select: groupSelect,
  });

  return NextResponse.json(
    {
      group: {
        ...group,
        createdAt: group.createdAt.toISOString(),
        updatedAt: group.updatedAt.toISOString(),
        memberCount: group._count.members,
        postCount: group._count.posts,
        myRole: "ADMIN" as const,
      },
    },
    { status: 201 },
  );
}
