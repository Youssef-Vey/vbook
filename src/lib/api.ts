import { NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { getFriendIds, isBlockedBetween } from "@/lib/friends";

/**
 * Shared server helpers for the feed / friends / groups / search routes.
 *
 * NOTE: `auth` comes from `src/lib/auth.ts` (owned by the auth agent). If
 * that file does not exist yet, these routes fail to compile until it lands.
 */

export const publicUserSelect = {
  id: true,
  name: true,
  username: true,
  avatarUrl: true,
  className: true,
  role: true,
} satisfies Prisma.UserSelect;

/** The signed-in user's id, or null when there is no session. */
export async function getSessionUserId(): Promise<string | null> {
  const session = await auth();
  return session?.user?.id ?? null;
}

/** 401 JSON response helper. */
export function unauthorized() {
  return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
}

/** Parse `?limit=` (default 20, clamped 1..100) and `?cursor=` (a post id). */
export function parsePagination(searchParams: URLSearchParams): {
  limit: number;
  cursor: string | null;
} {
  const raw = Number(searchParams.get("limit") ?? "20");
  const limit = Number.isFinite(raw) ? Math.min(100, Math.max(1, Math.floor(raw))) : 20;
  return { limit, cursor: searchParams.get("cursor") };
}

/**
 * Cursor condition for `createdAt desc, id desc` ordering: the cursor is a
 * post/comment id; rows strictly older than it (or same timestamp, smaller
 * id) come next.
 */
export function cursorWhere(
  cursor: string | null,
  model: "post",
): Promise<Prisma.PostWhereInput | undefined>;
export function cursorWhere(
  cursor: string | null,
  model: "comment",
): Promise<Prisma.CommentWhereInput | undefined>;
export async function cursorWhere(
  cursor: string | null,
  model: "post" | "comment",
): Promise<Prisma.PostWhereInput | Prisma.CommentWhereInput | undefined> {
  if (!cursor) return undefined;
  const row =
    model === "post"
      ? await db.post.findUnique({ where: { id: cursor }, select: { createdAt: true } })
      : await db.comment.findUnique({ where: { id: cursor }, select: { createdAt: true } });
  if (!row) return undefined;
  return {
    OR: [
      { createdAt: { lt: row.createdAt } },
      { createdAt: row.createdAt, id: { lt: cursor } },
    ],
  };
}

/**
 * Feed visibility for a viewer.
 *
 * A post is visible when ANY of these hold:
 * - the viewer wrote it;
 * - it is not in a group and its author is PUBLIC;
 * - it is not in a group, its author is FRIENDS-only, and the viewer is a
 *   friend of the author;
 * - it is in a PUBLIC group;
 * - it is in a PRIVATE group and the viewer is a member.
 * Posts by users who blocked the viewer (or whom the viewer blocked) are
 * never visible, except the viewer's own posts.
 */
export async function feedVisibilityWhere(
  viewerId: string,
): Promise<Prisma.PostWhereInput> {
  const friendIds = await getFriendIds(db, viewerId);
  const blocked = await db.block.findMany({
    where: { OR: [{ blockerId: viewerId }, { blockedId: viewerId }] },
    select: { blockerId: true, blockedId: true },
  });
  const blockedIds = new Set<string>();
  for (const b of blocked) {
    blockedIds.add(b.blockerId === viewerId ? b.blockedId : b.blockerId);
  }

  return {
    AND: [
      {
        OR: [
          { authorId: viewerId },
          {
            authorId: { notIn: [...blockedIds] },
            OR: [
              { groupId: null, author: { privacy: "PUBLIC" } },
              {
                groupId: null,
                authorId: { in: friendIds },
                author: { privacy: "FRIENDS" },
              },
              { groupId: { not: null }, group: { privacy: "PUBLIC" } },
              {
                groupId: { not: null },
                group: { members: { some: { userId: viewerId } } },
              },
            ],
          },
        ],
      },
    ],
  };
}

/** Can `viewerId` see this single post (used by detail/comment/like routes)? */
export async function canViewPost(
  viewerId: string,
  post: {
    authorId: string;
    groupId: string | null;
    author: { privacy: "PUBLIC" | "FRIENDS" | "PRIVATE" };
    group: { privacy: "PUBLIC" | "PRIVATE" } | null;
  },
): Promise<boolean> {
  if (post.authorId === viewerId) return true;
  if (await isBlockedBetween(db, viewerId, post.authorId)) return false;
  if (post.groupId && post.group) {
    if (post.group.privacy === "PUBLIC") return true;
    const member = await db.groupMember.findUnique({
      where: { groupId_userId: { groupId: post.groupId, userId: viewerId } },
      select: { id: true },
    });
    return member !== null;
  }
  if (post.author.privacy === "PUBLIC") return true;
  if (post.author.privacy === "FRIENDS") {
    const friends = await getFriendIds(db, viewerId);
    return friends.includes(post.authorId);
  }
  return false; // PRIVATE author
}

export type PostWithRelations = Prisma.PostGetPayload<{
  include: {
    author: { select: typeof publicUserSelect };
    group: { select: { id: true; name: true; privacy: true } };
    media: true;
    _count: { select: { reactions: true; comments: true } };
  };
}>;

/** Serialize a post for the client, with the viewer's own reaction/save state. */
export async function serializePosts(
  posts: PostWithRelations[],
  viewerId: string,
) {
  const ids = posts.map((p) => p.id);
  const [myReactions, mySaves] = await Promise.all([
    ids.length
      ? db.reaction.findMany({
          where: { userId: viewerId, postId: { in: ids } },
          select: { postId: true, type: true },
        })
      : Promise.resolve([]),
    ids.length
      ? db.savedPost.findMany({
          where: { userId: viewerId, postId: { in: ids } },
          select: { postId: true },
        })
      : Promise.resolve([]),
  ]);
  const reactionByPost = new Map(myReactions.map((r) => [r.postId, r.type]));
  const savedIds = new Set(mySaves.map((s) => s.postId));

  return posts.map((p) => ({
    id: p.id,
    content: p.content,
    linkUrl: p.linkUrl,
    groupId: p.groupId,
    isAnnouncement: p.isAnnouncement,
    createdAt: p.createdAt.toISOString(),
    updatedAt: p.updatedAt.toISOString(),
    author: p.author,
    group: p.group,
    media: p.media.map((m) => ({ id: m.id, url: m.url, type: m.type })),
    reactionCount: p._count.reactions,
    commentCount: p._count.comments,
    myReaction: reactionByPost.get(p.id) ?? null,
    isSaved: savedIds.has(p.id),
  }));
}

export type SerializedPost = Awaited<ReturnType<typeof serializePosts>>[number];

export const postInclude = {
  author: { select: publicUserSelect },
  group: { select: { id: true, name: true, privacy: true } },
  media: true,
  _count: { select: { reactions: true, comments: true } },
} satisfies Prisma.PostInclude;
