import { describe, expect, it } from "vitest";
import { canSendFriendRequest } from "@/lib/friends";

const base = {
  selfId: "user-a",
  targetId: "user-b",
  existingRequest: null,
  isFriend: false,
  blockedByEither: false,
} as const;

describe("canSendFriendRequest", () => {
  it("allows a fresh request", () => {
    expect(canSendFriendRequest(base)).toEqual({ ok: true });
  });

  it("rejects sending a request to yourself", () => {
    expect(canSendFriendRequest({ ...base, targetId: "user-a" })).toEqual({
      ok: false,
      reason: expect.stringContaining("yourself"),
    });
  });

  it("rejects when either user blocked the other", () => {
    expect(canSendFriendRequest({ ...base, blockedByEither: true }).ok).toBe(false);
  });

  it("rejects when already friends", () => {
    expect(canSendFriendRequest({ ...base, isFriend: true })).toEqual({
      ok: false,
      reason: expect.stringContaining("already friends"),
    });
  });

  it("rejects a duplicate pending request (either direction)", () => {
    expect(
      canSendFriendRequest({
        ...base,
        existingRequest: { id: "req-1", senderId: "user-a", receiverId: "user-b", status: "PENDING" },
      }),
    ).toEqual({ ok: false, reason: expect.stringContaining("already pending") });
    expect(
      canSendFriendRequest({
        ...base,
        existingRequest: { id: "req-1", senderId: "user-b", receiverId: "user-a", status: "PENDING" },
      }).ok,
    ).toBe(false);
  });

  it("rejects when a previous request was already accepted", () => {
    expect(
      canSendFriendRequest({
        ...base,
        existingRequest: { id: "req-1", senderId: "user-a", receiverId: "user-b", status: "ACCEPTED" },
      }).ok,
    ).toBe(false);
  });

  it("allows a new request after a rejection or cancellation", () => {
    expect(
      canSendFriendRequest({
        ...base,
        existingRequest: { id: "req-1", senderId: "user-a", receiverId: "user-b", status: "REJECTED" },
      }),
    ).toEqual({ ok: true });
    expect(
      canSendFriendRequest({
        ...base,
        existingRequest: { id: "req-1", senderId: "user-b", receiverId: "user-a", status: "CANCELLED" },
      }),
    ).toEqual({ ok: true });
  });
});
