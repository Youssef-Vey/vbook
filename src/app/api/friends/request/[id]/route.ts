import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { friendRequestActionSchema } from "@/lib/validations/friends";
import { getSessionUserId, unauthorized } from "@/lib/api";

type Params = { params: Promise<{ id: string }> };

/**
 * POST /api/friends/request/[id] — act on a friend request.
 * - ACCEPT: receiver accepts; creates both Friendship rows, notifies sender.
 * - REJECT: receiver declines.
 * - CANCEL: sender withdraws a pending request.
 */
export async function POST(req: NextRequest, { params }: Params) {
  const viewerId = await getSessionUserId();
  if (!viewerId) return unauthorized();
  const { id } = await params;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }
  const parsed = friendRequestActionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", issues: parsed.error.issues },
      { status: 400 },
    );
  }

  const request = await db.friendRequest.findUnique({ where: { id } });
  if (!request) return NextResponse.json({ error: "Friend request not found" }, { status: 404 });
  if (request.status !== "PENDING") {
    return NextResponse.json(
      { error: `Friend request is already ${request.status.toLowerCase()}` },
      { status: 409 },
    );
  }

  const { action } = parsed.data;
  if (action === "CANCEL") {
    if (request.senderId !== viewerId) {
      return NextResponse.json({ error: "Only the sender can cancel a request" }, { status: 403 });
    }
    const updated = await db.friendRequest.update({
      where: { id },
      data: { status: "CANCELLED" },
    });
    return NextResponse.json({ request: updated });
  }

  // ACCEPT / REJECT are receiver-only.
  if (request.receiverId !== viewerId) {
    return NextResponse.json({ error: "Only the receiver can answer a request" }, { status: 403 });
  }

  if (action === "REJECT") {
    const updated = await db.friendRequest.update({
      where: { id },
      data: { status: "REJECTED" },
    });
    return NextResponse.json({ request: updated });
  }

  // ACCEPT — create the friendship in both directions, atomically.
  const updated = await db.$transaction(async (tx) => {
    const req = await tx.friendRequest.update({
      where: { id },
      data: { status: "ACCEPTED" },
    });
    await tx.friendship.upsert({
      where: { userId_friendId: { userId: request.senderId, friendId: request.receiverId } },
      update: { status: "ACCEPTED" },
      create: { userId: request.senderId, friendId: request.receiverId, status: "ACCEPTED" },
    });
    await tx.friendship.upsert({
      where: { userId_friendId: { userId: request.receiverId, friendId: request.senderId } },
      update: { status: "ACCEPTED" },
      create: { userId: request.receiverId, friendId: request.senderId, status: "ACCEPTED" },
    });
    return req;
  });

  await db.notification.create({
    data: {
      userId: request.senderId,
      actorId: viewerId,
      type: "FRIEND_ACCEPTED",
      entityId: request.id,
      entityType: "FRIEND_REQUEST",
      message: "accepted your friend request",
    },
  });

  return NextResponse.json({ request: updated });
}
