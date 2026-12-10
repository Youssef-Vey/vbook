import { describe, expect, it } from "vitest";
import {
  notificationPreferencesSchema,
  shouldDeliverNotification,
  preferenceKeyForType,
  DEFAULT_NOTIFICATION_PREFERENCES,
} from "@/lib/validations/notifications";
import {
  sendMessageSchema,
  createConversationSchema,
  reportMessageSchema,
  blockUserSchema,
} from "@/lib/validations/messaging";
import { countUnreadMessages } from "@/lib/messaging";

describe("sendMessageSchema", () => {
  it("accepts text content for an existing conversation", () => {
    const parsed = sendMessageSchema.safeParse({
      conversationId: "conv_1",
      content: "Hello!",
    });
    expect(parsed.success).toBe(true);
  });

  it("accepts an image-only message for a new recipient", () => {
    const parsed = sendMessageSchema.safeParse({
      recipientId: "user_1",
      imageUrl: "https://example.com/pic.png",
    });
    expect(parsed.success).toBe(true);
  });

  it("rejects a message with neither conversationId nor recipientId", () => {
    const parsed = sendMessageSchema.safeParse({ content: "hi" });
    expect(parsed.success).toBe(false);
  });

  it("rejects a message with both conversationId and recipientId", () => {
    const parsed = sendMessageSchema.safeParse({
      conversationId: "conv_1",
      recipientId: "user_1",
      content: "hi",
    });
    expect(parsed.success).toBe(false);
  });

  it("rejects a message with neither content nor imageUrl", () => {
    const parsed = sendMessageSchema.safeParse({ conversationId: "conv_1" });
    expect(parsed.success).toBe(false);
  });

  it("rejects empty content and content over 5000 chars", () => {
    expect(
      sendMessageSchema.safeParse({ conversationId: "c", content: "   " })
        .success
    ).toBe(false);
    expect(
      sendMessageSchema.safeParse({ conversationId: "c", content: "x".repeat(5001) })
        .success
    ).toBe(false);
    expect(
      sendMessageSchema.safeParse({ conversationId: "c", content: "x".repeat(5000) })
        .success
    ).toBe(true);
  });

  it("rejects a non-URL imageUrl", () => {
    expect(
      sendMessageSchema.safeParse({ conversationId: "c", imageUrl: "not-a-url" })
        .success
    ).toBe(false);
  });
});

describe("createConversationSchema / reportMessageSchema / blockUserSchema", () => {
  it("requires recipientId for a new conversation", () => {
    expect(createConversationSchema.safeParse({}).success).toBe(false);
    expect(
      createConversationSchema.safeParse({ recipientId: "user_1" }).success
    ).toBe(true);
  });

  it("requires a non-empty report reason of at most 1000 chars", () => {
    expect(reportMessageSchema.safeParse({ reason: "" }).success).toBe(false);
    expect(
      reportMessageSchema.safeParse({ reason: "Spam" }).success
    ).toBe(true);
    expect(
      reportMessageSchema.safeParse({ reason: "x".repeat(1001) }).success
    ).toBe(false);
  });

  it("requires userId to block", () => {
    expect(blockUserSchema.safeParse({}).success).toBe(false);
    expect(blockUserSchema.safeParse({ userId: "user_1" }).success).toBe(true);
  });
});

describe("notification preferences", () => {
  it("defaults every toggle to true", () => {
    expect(Object.values(DEFAULT_NOTIFICATION_PREFERENCES).every(Boolean)).toBe(
      true
    );
    const parsed = notificationPreferencesSchema.safeParse({});
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data).toEqual(DEFAULT_NOTIFICATION_PREFERENCES);
    }
  });

  it("maps each NotificationType to a preference key", () => {
    expect(preferenceKeyForType("FRIEND_REQUEST")).toBe("friendRequest");
    expect(preferenceKeyForType("MESSAGE")).toBe("message");
    expect(preferenceKeyForType("GROUP_INVITE")).toBe("groupInvite");
    expect(preferenceKeyForType("REPORT")).toBe("report");
  });

  it("delivers everything when no preferences are supplied", () => {
    expect(shouldDeliverNotification("MESSAGE")).toBe(true);
    expect(shouldDeliverNotification("LIKE", null)).toBe(true);
  });

  it("suppresses a type whose toggle is off, and only that type", () => {
    const prefs = { ...DEFAULT_NOTIFICATION_PREFERENCES, like: false };
    expect(shouldDeliverNotification("LIKE", prefs)).toBe(false);
    expect(shouldDeliverNotification("MESSAGE", prefs)).toBe(true);
  });
});

describe("countUnreadMessages", () => {
  const base = [
    {
      senderId: "other",
      createdAt: new Date("2026-12-09T10:00:00Z"),
      deletedAt: null,
    },
    {
      senderId: "other",
      createdAt: new Date("2026-12-09T11:00:00Z"),
      deletedAt: null,
    },
    {
      senderId: "me",
      createdAt: new Date("2026-12-09T12:00:00Z"),
      deletedAt: null,
    },
    {
      senderId: "other",
      createdAt: new Date("2026-12-09T13:00:00Z"),
      deletedAt: new Date("2026-12-09T13:01:00Z"),
    },
  ];

  it("counts other-side messages after lastReadAt, ignoring mine and deleted", () => {
    expect(
      countUnreadMessages(base, "me", new Date("2026-12-09T10:30:00Z"))
    ).toBe(1);
  });

  it("counts all other-side messages when never read", () => {
    expect(countUnreadMessages(base, "me", null)).toBe(2);
  });

  it("counts zero when everything was read", () => {
    expect(
      countUnreadMessages(base, "me", new Date("2026-12-09T14:00:00Z"))
    ).toBe(0);
  });
});
