import type { Server as HttpServer } from "node:http";
import { Server as SocketIOServer, type Socket } from "socket.io";
import { db } from "@/lib/db";
import {
  SOCKET_EVENTS,
  conversationRoom,
  userRoom,
} from "@/lib/socket-events";

// Re-export the client-safe event/room helpers so server code and tests
// can keep importing them from here.
export {
  SOCKET_EVENTS,
  conversationRoom,
  parseConversationRoom,
  parseUserRoom,
  userRoom,
} from "@/lib/socket-events";
export type { SocketEventName } from "@/lib/socket-events";

/**
 * Socket.IO realtime layer.
 *
 * HOW IT RUNS: Next.js (including Vercel serverless) cannot hold the
 * long-lived WebSocket connections Socket.IO needs, so realtime runs on the
 * custom server in `socket-server.ts` at the project root:
 *
 *   npx tsx socket-server.ts
 *
 * That server serves the Next.js app AND the Socket.IO server on the same
 * port. API routes never require a live socket server — the emit helpers
 * below no-op when no server is running, so REST still works everywhere
 * and the messages page falls back to polling (refetch every 5s) when the
 * socket is disconnected.
 *
 * AUTH: sockets authenticate with the NextAuth database session. The client
 * sends its session token in `handshake.auth.token` (or the browser sends
 * the `authjs.session-token` cookie); the server looks the token up in the
 * `Session` table and rejects the connection when it is missing/expired.
 * Unauthenticated sockets are rejected at the handshake.
 *
 * ROOMS: every user joins `user:<userId>` on connect; every open
 * conversation is joined as `conv:<conversationId>`.
 */

// Event names + room helpers live in src/lib/socket-events.ts (client-safe,
// pure — unit-tested in src/lib/socket.test.ts) and are re-exported above.

// ---------------------------------------------------------------------------
// Server state (module-level so API routes can emit via the emit helpers).
// ---------------------------------------------------------------------------

let io: SocketIOServer | null = null;

/** The live Socket.IO server, or null when the custom server isn't running. */
export function getSocketServer(): SocketIOServer | null {
  return io;
}

/** userId -> set of connected socket ids (one user may have many tabs). */
const onlineSockets = new Map<string, Set<string>>();

/** User ids with at least one live socket connection. */
export function getOnlineUserIds(): string[] {
  return [...onlineSockets.keys()];
}

export function isUserOnline(userId: string): boolean {
  return onlineSockets.has(userId);
}

// ---------------------------------------------------------------------------
// Client-safe emit helpers.
// These are safe to call from API routes and services: when the custom
// socket server is not running (`io` is null) they simply no-op, so REST
// works everywhere and realtime is an enhancement, not a requirement.
// ---------------------------------------------------------------------------

/** Emit an event to one user's personal room (no-op without a socket server). */
export function emitToUser(
  userId: string,
  event: string,
  payload: unknown
): void {
  io?.to(userRoom(userId)).emit(event, payload);
}

/** Emit an event to a conversation room (no-op without a socket server). */
export function emitToConversation(
  conversationId: string,
  event: string,
  payload: unknown
): void {
  io?.to(conversationRoom(conversationId)).emit(event, payload);
}

/** Emit a `notification:new` event to a user (no-op without a socket server). */
export function emitNotificationToUser(
  userId: string,
  notification: unknown
): void {
  emitToUser(userId, SOCKET_EVENTS.NOTIFICATION_NEW, notification);
}

type AuthedSocket = Socket & { data: { userId: string } };

function parseSessionTokenFromCookie(cookieHeader: string | undefined): string | null {
  if (!cookieHeader) return null;
  for (const part of cookieHeader.split(";")) {
    const [name, ...rest] = part.trim().split("=");
    if (
      name === "authjs.session-token" ||
      name === "__Secure-authjs.session-token"
    ) {
      return decodeURIComponent(rest.join("="));
    }
  }
  return null;
}

/** Resolve a socket handshake to a user id via the NextAuth Session table. */
export async function getUserIdFromHandshake(
  socket: Socket
): Promise<string | null> {
  const token =
    (typeof socket.handshake.auth?.token === "string"
      ? socket.handshake.auth.token
      : null) ?? parseSessionTokenFromCookie(socket.handshake.headers.cookie);
  if (!token) return null;
  const session = await db.session.findUnique({
    where: { sessionToken: token },
    select: { userId: true, expires: true },
  });
  if (!session || session.expires <= new Date()) return null;
  return session.userId;
}

function trackOnline(userId: string, socketId: string) {
  const set = onlineSockets.get(userId) ?? new Set<string>();
  set.add(socketId);
  onlineSockets.set(userId, set);
}

function trackOffline(userId: string, socketId: string) {
  const set = onlineSockets.get(userId);
  if (!set) return;
  set.delete(socketId);
  if (set.size === 0) onlineSockets.delete(userId);
}

/**
 * Attach Socket.IO to an HTTP server (called by socket-server.ts).
 * Calling it twice returns the existing server.
 */
export function initSocket(httpServer: HttpServer): SocketIOServer {
  if (io) return io;

  io = new SocketIOServer(httpServer, {
    path: "/socket.io",
    cors: {
      origin: process.env.NEXTAUTH_URL ?? "http://localhost:3000",
      credentials: true,
    },
  });

  io.use(async (socket, next) => {
    try {
      const userId = await getUserIdFromHandshake(socket);
      if (!userId) return next(new Error("Unauthorized"));
      (socket as AuthedSocket).data.userId = userId;
      next();
    } catch {
      next(new Error("Unauthorized"));
    }
  });

  io.on("connection", (socket) => {
    const authed = socket as AuthedSocket;
    const userId = authed.data.userId;
    const wasOffline = !onlineSockets.has(userId);
    trackOnline(userId, socket.id);
    void socket.join(userRoom(userId));
    if (wasOffline) {
      socket.broadcast.emit(SOCKET_EVENTS.USER_ONLINE, { userId });
    }

    socket.on(
      SOCKET_EVENTS.CONVERSATION_JOIN,
      (payload: { conversationId?: string }) => {
        if (payload?.conversationId) {
          void socket.join(conversationRoom(payload.conversationId));
        }
      }
    );
    socket.on(
      SOCKET_EVENTS.CONVERSATION_LEAVE,
      (payload: { conversationId?: string }) => {
        if (payload?.conversationId) {
          void socket.leave(conversationRoom(payload.conversationId));
        }
      }
    );

    // message:send — persist via the DB, then fan out. Blocked / non-member
    // sends are rejected with an error ack, never persisted.
    socket.on(
      SOCKET_EVENTS.MESSAGE_SEND,
      async (
        payload: {
          conversationId?: string;
          content?: string;
          imageUrl?: string;
        },
        ack?: (res: { ok: boolean; error?: string; message?: unknown }) => void
      ) => {
        try {
          const { conversationId, content, imageUrl } = payload ?? {};
          if (!conversationId || (!content && !imageUrl)) {
            ack?.({ ok: false, error: "conversationId and content/imageUrl are required" });
            return;
          }
          const membership = await db.conversationMember.findUnique({
            where: {
              conversationId_userId: { conversationId, userId },
            },
            select: { id: true },
          });
          if (!membership) {
            ack?.({ ok: false, error: "Not a member of this conversation" });
            return;
          }
          const other = await db.conversationMember.findFirst({
            where: { conversationId, userId: { not: userId } },
            select: { userId: true },
          });
          if (other) {
            const blocked = await db.block.findFirst({
              where: {
                OR: [
                  { blockerId: userId, blockedId: other.userId },
                  { blockerId: other.userId, blockedId: userId },
                ],
              },
              select: { id: true },
            });
            if (blocked) {
              ack?.({ ok: false, error: "Cannot message this user" });
              return;
            }
          }
          const sender = await db.user.findUnique({
            where: { id: userId },
            select: { id: true, name: true, username: true, avatarUrl: true },
          });
          const message = await db.message.create({
            data: {
              conversationId,
              senderId: userId,
              content: content ?? "",
              imageUrl: imageUrl ?? null,
            },
          });
          await db.conversation.update({
            where: { id: conversationId },
            data: { updatedAt: new Date() },
          });
          const wireMessage = {
            id: message.id,
            conversationId: message.conversationId,
            senderId: message.senderId,
            sender,
            content: message.content,
            imageUrl: message.imageUrl,
            status: message.status,
            createdAt: message.createdAt.toISOString(),
            deletedAt: null,
          };
          io?.to(conversationRoom(conversationId)).emit(
            SOCKET_EVENTS.MESSAGE_NEW,
            wireMessage
          );
          if (other && sender) {
            const notification = await db.notification.create({
              data: {
                userId: other.userId,
                actorId: userId,
                type: "MESSAGE",
                entityId: message.id,
                entityType: "Message",
                message: `${sender.name ?? sender.username} sent you a message`,
              },
            });
            emitNotificationToUser(other.userId, notification);
          }
          ack?.({ ok: true, message: wireMessage });
        } catch {
          ack?.({ ok: false, error: "Failed to send message" });
        }
      }
    );

    // message:read — mark the other side's messages READ, update my
    // lastReadAt, and tell the room so the sender sees read receipts.
    socket.on(
      SOCKET_EVENTS.MESSAGE_READ,
      async (payload: { conversationId?: string }) => {
        const conversationId = payload?.conversationId;
        if (!conversationId) return;
        const membership = await db.conversationMember.findUnique({
          where: {
            conversationId_userId: { conversationId, userId },
          },
          select: { id: true },
        });
        if (!membership) return;
        await db.message.updateMany({
          where: {
            conversationId,
            senderId: { not: userId },
            status: { not: "READ" },
            deletedAt: null,
          },
          data: { status: "READ" },
        });
        await db.conversationMember.update({
          where: {
            conversationId_userId: { conversationId, userId },
          },
          data: { lastReadAt: new Date() },
        });
        io?.to(conversationRoom(conversationId)).emit(
          SOCKET_EVENTS.MESSAGE_READ,
          { conversationId, readerId: userId }
        );
      }
    );

    // Typing indicators are broadcast-only — no DB write.
    const typing = (event: string) => (payload: { conversationId?: string }) => {
      if (!payload?.conversationId) return;
      socket
        .to(conversationRoom(payload.conversationId))
        .emit(event, { conversationId: payload.conversationId, userId });
    };
    socket.on(SOCKET_EVENTS.TYPING_START, typing(SOCKET_EVENTS.TYPING_START));
    socket.on(SOCKET_EVENTS.TYPING_STOP, typing(SOCKET_EVENTS.TYPING_STOP));

    socket.on("disconnect", () => {
      trackOffline(userId, socket.id);
      if (!onlineSockets.has(userId)) {
        socket.broadcast.emit(SOCKET_EVENTS.USER_OFFLINE, { userId });
      }
    });
  });

  return io;
}
