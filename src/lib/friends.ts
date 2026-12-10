import type { PrismaClient } from "@prisma/client";

/**
 * Friend-request rules, extracted as a pure function so the route handler
 * and the unit tests share exactly one source of truth.
 */

export type ExistingFriendRequest = {
  id: string;
  senderId: string;
  receiverId: string;
  status: "PENDING" | "ACCEPTED" | "REJECTED" | "CANCELLED";
};

export type CanSendFriendRequestInput = {
  selfId: string;
  targetId: string;
  /** Any FriendRequest row between the two users (either direction). */
  existingRequest: ExistingFriendRequest | null;
  /** True when an ACCEPTED Friendship row exists in either direction. */
  isFriend: boolean;
  /** True when either user has blocked the other. */
  blockedByEither: boolean;
};

export type CanSendFriendRequestResult =
  | { ok: true }
  | { ok: false; reason: string };

export function canSendFriendRequest(
  input: CanSendFriendRequestInput,
): CanSendFriendRequestResult {
  const { selfId, targetId, existingRequest, isFriend, blockedByEither } =
    input;

  if (selfId === targetId) {
    return { ok: false, reason: "You cannot send a friend request to yourself." };
  }
  if (blockedByEither) {
    return { ok: false, reason: "You cannot send a friend request to this user." };
  }
  if (isFriend) {
    return { ok: false, reason: "You are already friends." };
  }
  if (existingRequest?.status === "PENDING") {
    return { ok: false, reason: "A friend request is already pending." };
  }
  if (existingRequest?.status === "ACCEPTED") {
    return { ok: false, reason: "You are already friends." };
  }
  return { ok: true };
}

/** DB-backed helpers used by the friends/search/feed routes. */

type DbLike = Pick<
  PrismaClient,
  "friendship" | "friendRequest" | "block"
>;

/** Accepted friend ids for a user (both directions of Friendship). */
export async function getFriendIds(
  db: DbLike,
  userId: string,
): Promise<string[]> {
  const rows = await db.friendship.findMany({
    where: {
      status: "ACCEPTED",
      OR: [{ userId }, { friendId: userId }],
    },
    select: { userId: true, friendId: true },
  });
  const ids = new Set<string>();
  for (const r of rows) {
    ids.add(r.userId === userId ? r.friendId : r.userId);
  }
  return [...ids];
}

export async function areFriends(
  db: DbLike,
  a: string,
  b: string,
): Promise<boolean> {
  const row = await db.friendship.findFirst({
    where: {
      status: "ACCEPTED",
      OR: [
        { userId: a, friendId: b },
        { userId: b, friendId: a },
      ],
    },
    select: { id: true },
  });
  return row !== null;
}

export async function isBlockedBetween(
  db: DbLike,
  a: string,
  b: string,
): Promise<boolean> {
  const row = await db.block.findFirst({
    where: {
      OR: [
        { blockerId: a, blockedId: b },
        { blockerId: b, blockedId: a },
      ],
    },
    select: { id: true },
  });
  return row !== null;
}

export async function findFriendRequestBetween(
  db: DbLike,
  a: string,
  b: string,
): Promise<ExistingFriendRequest | null> {
  const row = await db.friendRequest.findFirst({
    where: {
      OR: [
        { senderId: a, receiverId: b },
        { senderId: b, receiverId: a },
      ],
    },
    orderBy: { createdAt: "desc" },
    select: { id: true, senderId: true, receiverId: true, status: true },
  });
  return row;
}
