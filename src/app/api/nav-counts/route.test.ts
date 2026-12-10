import { describe, expect, it, vi, beforeEach } from "vitest";

// GET /api/nav-counts must return exactly the counts the linked pages
// show, computed with the same definitions those pages use:
// - unreadMessages: countUnreadMessages over my conversations
//   (other-side messages after my per-conversation lastReadAt)
// - pendingFriendRequests: FriendRequest rows where I am the receiver
//   and status is PENDING (same as GET /api/friends?type=received)
// - unreadNotifications: getUnreadCount (same as GET /api/notifications)
// Auth and the database are mocked; no live DB is touched.
vi.mock("@/lib/session", () => ({ getSessionUserId: vi.fn() }));

vi.mock("@/lib/db", () => ({
  db: {
    conversationMember: { findMany: vi.fn() },
    message: { findMany: vi.fn() },
    friendRequest: { count: vi.fn() },
    notification: { count: vi.fn() },
  },
}));

import { getSessionUserId } from "@/lib/session";
import { db } from "@/lib/db";
import { GET } from "./route";

const OWNER_ID = "cm-owner-0000000000000001";
const DIANA_ID = "cm-diana-00000000000000001";
const OTHER_ID = "cm-other-00000000000000001";

const mockSessionUserId = vi.mocked(getSessionUserId);
const mockMemberships = vi.mocked(db.conversationMember.findMany);
const mockMessages = vi.mocked(db.message.findMany);
const mockFriendRequests = vi.mocked(db.friendRequest.count);
const mockNotifications = vi.mocked(db.notification.count);

beforeEach(() => {
  vi.clearAllMocks();
  mockSessionUserId.mockResolvedValue(OWNER_ID);
  mockMemberships.mockResolvedValue([]);
  mockMessages.mockResolvedValue([]);
  mockFriendRequests.mockResolvedValue(0);
  mockNotifications.mockResolvedValue(0);
});

function msg(
  conversationId: string,
  senderId: string,
  createdAt: string,
  deletedAt: string | null = null
) {
  return {
    conversationId,
    senderId,
    createdAt: new Date(createdAt),
    deletedAt: deletedAt ? new Date(deletedAt) : null,
  };
}

describe("GET /api/nav-counts", () => {
  it("returns 401 when logged out", async () => {
    mockSessionUserId.mockResolvedValue(null);
    const res = await GET();
    expect(res.status).toBe(401);
  });

  it("returns the signed-in user's own counts, using the pages' definitions", async () => {
    mockMemberships.mockResolvedValue([
      {
        conversationId: "conv-a",
        lastReadAt: new Date("2026-12-10T10:00:00.000Z"),
      },
      { conversationId: "conv-b", lastReadAt: null },
    ] as never);
    mockMessages.mockResolvedValue([
      // conv-a: 2 unread (other, after lastReadAt, not deleted)
      msg("conv-a", DIANA_ID, "2026-12-10T10:05:00.000Z"),
      msg("conv-a", DIANA_ID, "2026-12-10T10:06:00.000Z"),
      // before lastReadAt: already read
      msg("conv-a", DIANA_ID, "2026-12-10T09:00:00.000Z"),
      // from me: never unread
      msg("conv-a", OWNER_ID, "2026-12-10T10:07:00.000Z"),
      // soft-deleted: never unread
      msg("conv-a", DIANA_ID, "2026-12-10T10:08:00.000Z", "2026-12-10T10:09:00.000Z"),
      // conv-b (never read): 1 unread
      msg("conv-b", OTHER_ID, "2026-12-10T11:00:00.000Z"),
    ] as never);
    mockFriendRequests.mockResolvedValue(2);
    mockNotifications.mockResolvedValue(5);

    const res = await GET();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      unreadMessages: 3,
      pendingFriendRequests: 2,
      unreadNotifications: 5,
    });

    // Counts are scoped to the signed-in user, with the pages' filters.
    expect(mockMemberships).toHaveBeenCalledWith({
      where: { userId: OWNER_ID },
      select: { conversationId: true, lastReadAt: true },
    });
    expect(mockFriendRequests).toHaveBeenCalledWith({
      where: { receiverId: OWNER_ID, status: "PENDING" },
    });
    expect(mockNotifications).toHaveBeenCalledWith({
      where: { userId: OWNER_ID, isRead: false },
    });
    const messageCall = mockMessages.mock.calls[0]?.[0];
    expect(messageCall?.where).toMatchObject({
      senderId: { not: OWNER_ID },
      deletedAt: null,
    });
  });

  it("returns zero unread messages and skips the message query with no conversations", async () => {
    mockMemberships.mockResolvedValue([]);
    mockFriendRequests.mockResolvedValue(1);
    mockNotifications.mockResolvedValue(0);

    const res = await GET();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      unreadMessages: 0,
      pendingFriendRequests: 1,
      unreadNotifications: 0,
    });
    expect(mockMessages).not.toHaveBeenCalled();
  });
});
