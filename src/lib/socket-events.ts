/**
 * Socket.IO event names + room helpers.
 *
 * Client-safe: this module has NO Node.js imports and NO database imports,
 * so client components (e.g. the messages page) may import it freely.
 * Server-only socket code lives in src/lib/socket.ts, which re-exports
 * everything from here.
 */

export const SOCKET_EVENTS = {
  MESSAGE_SEND: "message:send",
  MESSAGE_NEW: "message:new",
  MESSAGE_READ: "message:read",
  MESSAGE_DELETED: "message:deleted",
  TYPING_START: "typing:start",
  TYPING_STOP: "typing:stop",
  NOTIFICATION_NEW: "notification:new",
  USER_ONLINE: "user:online",
  USER_OFFLINE: "user:offline",
  CONVERSATION_JOIN: "conversation:join",
  CONVERSATION_LEAVE: "conversation:leave",
} as const;

export type SocketEventName =
  (typeof SOCKET_EVENTS)[keyof typeof SOCKET_EVENTS];

/** Personal room for a user: `user:<userId>`. */
export function userRoom(userId: string): string {
  return `user:${userId}`;
}

/** Room for a conversation: `conv:<conversationId>`. */
export function conversationRoom(conversationId: string): string {
  return `conv:${conversationId}`;
}

/** Extract the user id from a `user:<id>` room name, or null. */
export function parseUserRoom(room: string): string | null {
  return room.startsWith("user:") ? room.slice("user:".length) : null;
}

/** Extract the conversation id from a `conv:<id>` room name, or null. */
export function parseConversationRoom(room: string): string | null {
  return room.startsWith("conv:") ? room.slice("conv:".length) : null;
}
