import { describe, expect, it } from "vitest";
import {
  profileFriendshipState,
  type PendingFriendRequest,
} from "./profile-actions";

function pending(
  senderId: string,
  status: PendingFriendRequest["status"] = "PENDING",
): PendingFriendRequest {
  return { id: "req-1", senderId, status };
}

describe("profileFriendshipState", () => {
  it("own profile shows no actions", () => {
    expect(
      profileFriendshipState({
        viewerId: "u1",
        profileUserId: "u1",
        isFriend: false,
        pendingRequest: null,
      }),
    ).toBe("own");
    expect(
      profileFriendshipState({
        viewerId: null,
        profileUserId: "u2",
        isFriend: false,
        pendingRequest: null,
      }),
    ).toBe("own");
  });

  it("friends see the Friends + Message state", () => {
    expect(
      profileFriendshipState({
        viewerId: "u1",
        profileUserId: "u2",
        isFriend: true,
        pendingRequest: null,
      }),
    ).toBe("friends");
  });

  it("a request I sent shows pending-sent", () => {
    expect(
      profileFriendshipState({
        viewerId: "u1",
        profileUserId: "u2",
        isFriend: false,
        pendingRequest: pending("u1"),
      }),
    ).toBe("pending-sent");
  });

  it("a request they sent me shows pending-received", () => {
    expect(
      profileFriendshipState({
        viewerId: "u1",
        profileUserId: "u2",
        isFriend: false,
        pendingRequest: pending("u2"),
      }),
    ).toBe("pending-received");
  });

  it("no relationship shows the Add Friend state", () => {
    expect(
      profileFriendshipState({
        viewerId: "u1",
        profileUserId: "u2",
        isFriend: false,
        pendingRequest: null,
      }),
    ).toBe("none");
  });

  it("a rejected or cancelled request is not pending — a fresh request is allowed", () => {
    for (const status of ["REJECTED", "CANCELLED", "ACCEPTED"] as const) {
      expect(
        profileFriendshipState({
          viewerId: "u1",
          profileUserId: "u2",
          isFriend: false,
          pendingRequest: pending("u1", status),
        }),
      ).toBe("none");
    }
  });
});
