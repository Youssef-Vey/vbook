import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSessionUserId, unauthorized } from "@/lib/api";

type Params = { params: Promise<{ id: string }> };

/**
 * POST /api/groups/[id]/join — join a public group, or leave a group you
 * belong to. Private groups cannot be joined directly (an admin must add
 * you); leaving a private group is allowed. The creator cannot leave their
 * own group without deleting it.
 */
export async function POST(_req: NextRequest, { params }: Params) {
  const viewerId = await getSessionUserId();
  if (!viewerId) return unauthorized();
  const { id } = await params;

  const group = await db.group.findUnique({
    where: { id },
    select: { id: true, privacy: true, creatorId: true },
  });
  if (!group) return NextResponse.json({ error: "Group not found" }, { status: 404 });

  const membership = await db.groupMember.findUnique({
    where: { groupId_userId: { groupId: id, userId: viewerId } },
    select: { id: true, role: true },
  });

  if (membership) {
    // Leave.
    if (group.creatorId === viewerId) {
      return NextResponse.json(
        { error: "The group creator cannot leave; delete the group instead" },
        { status: 403 },
      );
    }
    await db.groupMember.delete({ where: { id: membership.id } });
    return NextResponse.json({ joined: false });
  }

  // Join.
  if (group.privacy === "PRIVATE") {
    return NextResponse.json(
      { error: "This group is private. Ask a group admin to add you." },
      { status: 403 },
    );
  }
  await db.groupMember.create({
    data: { groupId: id, userId: viewerId, role: "MEMBER" },
  });
  return NextResponse.json({ joined: true, role: "MEMBER" }, { status: 201 });
}
