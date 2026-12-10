import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { updateGroupSchema } from "@/lib/validations/groups";
import { getSessionUserId, publicUserSelect, unauthorized } from "@/lib/api";

type Params = { params: Promise<{ id: string }> };

async function getMembership(groupId: string, userId: string) {
  return db.groupMember.findUnique({
    where: { groupId_userId: { groupId, userId } },
    select: { role: true },
  });
}

/** GET /api/groups/[id] — group detail + members (private groups: members only). */
export async function GET(_req: NextRequest, { params }: Params) {
  const viewerId = await getSessionUserId();
  if (!viewerId) return unauthorized();
  const { id } = await params;

  const group = await db.group.findUnique({
    where: { id },
    include: {
      creator: { select: publicUserSelect },
      members: {
        include: { user: { select: publicUserSelect } },
        orderBy: { joinedAt: "asc" },
      },
      _count: { select: { members: true, posts: true } },
    },
  });
  if (!group) return NextResponse.json({ error: "Group not found" }, { status: 404 });

  const membership = await getMembership(id, viewerId);
  if (group.privacy === "PRIVATE" && !membership) {
    return NextResponse.json({ error: "Group not found" }, { status: 404 });
  }

  return NextResponse.json({
    group: {
      id: group.id,
      name: group.name,
      description: group.description,
      privacy: group.privacy,
      coverUrl: group.coverUrl,
      creatorId: group.creatorId,
      createdAt: group.createdAt.toISOString(),
      updatedAt: group.updatedAt.toISOString(),
      creator: group.creator,
      memberCount: group._count.members,
      postCount: group._count.posts,
      myRole: membership?.role ?? null,
      members: group.members.map((m) => ({
        user: m.user,
        role: m.role,
        joinedAt: m.joinedAt.toISOString(),
      })),
    },
  });
}

/** PATCH /api/groups/[id] — edit a group (group admins only). */
export async function PATCH(req: NextRequest, { params }: Params) {
  const viewerId = await getSessionUserId();
  if (!viewerId) return unauthorized();
  const { id } = await params;

  const group = await db.group.findUnique({ where: { id }, select: { id: true } });
  if (!group) return NextResponse.json({ error: "Group not found" }, { status: 404 });

  const membership = await getMembership(id, viewerId);
  if (membership?.role !== "ADMIN") {
    return NextResponse.json({ error: "Only group admins can edit this group" }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }
  const parsed = updateGroupSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", issues: parsed.error.issues },
      { status: 400 },
    );
  }

  const updated = await db.group.update({
    where: { id },
    data: {
      ...(parsed.data.name !== undefined ? { name: parsed.data.name } : {}),
      ...(parsed.data.description !== undefined ? { description: parsed.data.description } : {}),
      ...(parsed.data.privacy !== undefined ? { privacy: parsed.data.privacy } : {}),
      ...(parsed.data.coverUrl !== undefined ? { coverUrl: parsed.data.coverUrl } : {}),
    },
  });
  return NextResponse.json({ group: updated });
}

/** DELETE /api/groups/[id] — delete a group (creator or group admin). */
export async function DELETE(_req: NextRequest, { params }: Params) {
  const viewerId = await getSessionUserId();
  if (!viewerId) return unauthorized();
  const { id } = await params;

  const group = await db.group.findUnique({
    where: { id },
    select: { id: true, creatorId: true },
  });
  if (!group) return NextResponse.json({ error: "Group not found" }, { status: 404 });

  const membership = await getMembership(id, viewerId);
  const isCreator = group.creatorId === viewerId;
  if (!isCreator && membership?.role !== "ADMIN") {
    return NextResponse.json({ error: "Only the creator or a group admin can delete this group" }, { status: 403 });
  }

  await db.group.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
