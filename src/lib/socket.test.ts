import { describe, expect, it } from "vitest";
import {
  SOCKET_EVENTS,
  userRoom,
  conversationRoom,
  parseUserRoom,
  parseConversationRoom,
} from "@/lib/socket";

describe("socket room helpers", () => {
  it("builds user rooms as user:<id>", () => {
    expect(userRoom("abc123")).toBe("user:abc123");
  });

  it("builds conversation rooms as conv:<id>", () => {
    expect(conversationRoom("conv_9")).toBe("conv:conv_9");
  });

  it("parses user rooms back to the id", () => {
    expect(parseUserRoom("user:abc123")).toBe("abc123");
    expect(parseUserRoom("conv:abc123")).toBe(null);
    expect(parseUserRoom("user:")).toBe("");
  });

  it("parses conversation rooms back to the id", () => {
    expect(parseConversationRoom("conv:conv_9")).toBe("conv_9");
    expect(parseConversationRoom("user:conv_9")).toBe(null);
  });

  it("room names round-trip", () => {
    const id = "user-42";
    expect(parseUserRoom(userRoom(id))).toBe(id);
    expect(parseConversationRoom(conversationRoom(id))).toBe(id);
  });
});

describe("socket event names", () => {
  it("uses namespaced event names", () => {
    expect(SOCKET_EVENTS.MESSAGE_SEND).toBe("message:send");
    expect(SOCKET_EVENTS.MESSAGE_NEW).toBe("message:new");
    expect(SOCKET_EVENTS.MESSAGE_READ).toBe("message:read");
    expect(SOCKET_EVENTS.TYPING_START).toBe("typing:start");
    expect(SOCKET_EVENTS.TYPING_STOP).toBe("typing:stop");
    expect(SOCKET_EVENTS.NOTIFICATION_NEW).toBe("notification:new");
    expect(SOCKET_EVENTS.USER_ONLINE).toBe("user:online");
    expect(SOCKET_EVENTS.USER_OFFLINE).toBe("user:offline");
    expect(SOCKET_EVENTS.CONVERSATION_JOIN).toBe("conversation:join");
    expect(SOCKET_EVENTS.CONVERSATION_LEAVE).toBe("conversation:leave");
  });

  it("has no duplicate event names", () => {
    const values = Object.values(SOCKET_EVENTS);
    expect(new Set(values).size).toBe(values.length);
  });
});
