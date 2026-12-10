import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { groupMemberRoleSchema } from "@/lib/validations/groups";
import { getSessionUserId, publicUserSelect, unauthorized } from "@/lib/api";

type Params = { params: Promise<{ id: string; userId: string }> };

async function requireGroupAdmin(groupId: string, viewerId: string) {
  const membership = await db.groupMember.findUnique({
    where: { groupId_userId: { groupId, userId: viewerId } },
    select: { role: true },
  });
  return membership?.role === "ADMIN";
}

/**
 * PATCH /api/groups/[id]/members/[userId] — change a member's role
 * (group admins only; the creator's role cannot be changed).
 */
export async function PATCH(req: NextRequest, { params }: Params) {
  const viewerId = await getSessionUserId();
  if (!viewerId) return unauthorized();
  const { id: groupId, userId } = await params;

  const group = await db.group.findUnique({
    where: { id: groupId },
    select: { id: true, creatorId: true },
  });
  if (!group) return NextResponse.json({ error: "Group not found" }, { status: 404 });
  if (!(await requireGroupAdmin(groupId, viewerId))) {
    return NextResponse.json({ error: "Only group admins can manage members" }, { status: 403 });
  }
  if (userId === group.creatorId) {
    return NextResponse.json({ error: "The group creator's role cannot be changed" }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }
  const parsed = groupMemberRoleSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", issues: parsed.error.issues },
      { status: 400 },
    );
  }

  const member = await db.groupMember.findUnique({
    where: { groupId_userId: { groupId, userId } },
    select: { id: true },
  });
  if (!member) return NextResponse.json({ error: "User is not a member of this group" }, { status: 404 });

  const updated = await db.groupMember.update({
    where: { id: member.id },
    data: { role: parsed.data.role },
    include: { user: { select: publicUserSelect } },
  });
  return NextResponse.json({ member: updated });
}

/**
 * DELETE /api/groups/[id]/members/[userId] — remove a member
 * (group admins only; the creator cannot be removed).
 */
export async function DELETE(_req: NextRequest, { params }: Params) {
  const viewerId = await getSessionUserId();
  if (!viewerId) return unauthorized();
  const { id: groupId, userId } = await params;

  const group = await db.group.findUnique({
    where: { id: groupId },
    select: { id: true, creatorId: true },
  });
  if (!group) return NextResponse.json({ error: "Group not found" }, { status: 404 });
  if (!(await requireGroupAdmin(groupId, viewerId))) {
    return NextResponse.json({ error: "Only group admins can manage members" }, { status: 403 });
  }
  if (userId === group.creatorId) {
    return NextResponse.json({ error: "The group creator cannot be removed" }, { status: 403 });
  }

  const member = await db.groupMember.findUnique({
    where: { groupId_userId: { groupId, userId } },
    select: { id: true },
  });
  if (!member) return NextResponse.json({ error: "User is not a member of this group" }, { status: 404 });

  await db.groupMember.delete({ where: { id: member.id } });
  return NextResponse.json({ ok: true });
}
