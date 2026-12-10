import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { sendFriendRequestSchema } from "@/lib/validations/friends";
import {
  areFriends,
  canSendFriendRequest,
  findFriendRequestBetween,
  isBlockedBetween,
} from "@/lib/friends";
import { getSessionUserId, unauthorized } from "@/lib/api";

/** POST /api/friends/request — send a friend request (no duplicates/self/blocked). */
export async function POST(req: NextRequest) {
  const viewerId = await getSessionUserId();
  if (!viewerId) return unauthorized();

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }
  const parsed = sendFriendRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", issues: parsed.error.issues },
      { status: 400 },
    );
  }
  const { receiverId } = parsed.data;

  const target = await db.user.findUnique({
    where: { id: receiverId },
    select: { id: true },
  });
  if (!target) return NextResponse.json({ error: "User not found" }, { status: 404 });

  const [existing, isFriend, blocked] = await Promise.all([
    findFriendRequestBetween(db, viewerId, receiverId),
    areFriends(db, viewerId, receiverId),
    isBlockedBetween(db, viewerId, receiverId),
  ]);

  const check = canSendFriendRequest({
    selfId: viewerId,
    targetId: receiverId,
    existingRequest: existing,
    isFriend,
    blockedByEither: blocked,
  });
  if (!check.ok) {
    return NextResponse.json({ error: check.reason }, { status: 409 });
  }

  // A previously rejected/cancelled request is revived as a fresh PENDING one.
  const request = await db.friendRequest.upsert({
    where: { senderId_receiverId: { senderId: viewerId, receiverId } },
    update: { status: "PENDING" },
    create: { senderId: viewerId, receiverId, status: "PENDING" },
    include: {
      sender: { select: { id: true, name: true, username: true, avatarUrl: true } },
      receiver: { select: { id: true, name: true, username: true, avatarUrl: true } },
    },
  });

  await db.notification.create({
    data: {
      userId: receiverId,
      actorId: viewerId,
      type: "FRIEND_REQUEST",
      entityId: request.id,
      entityType: "FRIEND_REQUEST",
      message: "sent you a friend request",
    },
  });

  return NextResponse.json({ request }, { status: 201 });
}
