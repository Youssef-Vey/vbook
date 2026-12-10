/** Client-side shapes returned by the feed / friends / groups APIs. */

export type PublicUser = {
  id: string;
  name: string | null;
  username: string;
  avatarUrl: string | null;
  className: string | null;
  role: string;
};

export type PostMediaItem = {
  id: string;
  url: string;
  type: "IMAGE" | "VIDEO";
};

export type FeedPost = {
  id: string;
  content: string;
  linkUrl: string | null;
  groupId: string | null;
  isAnnouncement: boolean;
  createdAt: string;
  updatedAt: string;
  author: PublicUser;
  group: { id: string; name: string; privacy: "PUBLIC" | "PRIVATE" } | null;
  media: PostMediaItem[];
  reactionCount: number;
  commentCount: number;
  myReaction: string | null;
  isSaved: boolean;
};

export type FeedComment = {
  id: string;
  postId: string;
  parentId: string | null;
  content: string;
  createdAt: string;
  updatedAt: string;
  author: PublicUser;
  reactionCount: number;
  replies?: FeedComment[];
};

export type FriendRequestItem = {
  id: string;
  status: string;
  createdAt: string;
  sender: PublicUser;
  receiver: PublicUser;
};

export type GroupSummary = {
  id: string;
  name: string;
  description: string | null;
  privacy: "PUBLIC" | "PRIVATE";
  coverUrl: string | null;
  creatorId: string;
  createdAt: string;
  updatedAt: string;
  creator?: PublicUser;
  memberCount: number;
  postCount: number;
  myRole: "MEMBER" | "ADMIN" | null;
};

export function initials(user: PublicUser): string {
  const base = user.name ?? user.username;
  return base
    .split(/\s+/)
    .map((w) => w[0])
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase();
}
