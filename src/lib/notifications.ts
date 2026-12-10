import { db } from "@/lib/db";
import { emitNotificationToUser } from "@/lib/socket";
import {
  shouldDeliverNotification,
  type NotificationPreferences,
} from "@/lib/validations/notifications";
import type { NotificationType } from "@prisma/client";

/**
 * Notification service (server-only: imports the Prisma client).
 *
 * `createNotification` writes the row and, when the custom socket server
 * is running, also emits `notification:new` to the recipient's personal
 * room. When no socket server is running the emit no-ops and the row is
 * still written — the notifications page polls the REST API as a fallback.
 *
 * Preferences: there is no server-side store for per-user toggles in this
 * phase (see src/lib/validations/notifications.ts). `createNotification`
 * accepts an optional `preferences` object from the caller; when it is
 * passed and the toggle for the notification type is off, nothing is
 * written. Callers that don't pass preferences always deliver.
 */

export type CreateNotificationInput = {
  userId: string;
  actorId?: string | null;
  type: NotificationType;
  entityId?: string | null;
  entityType?: string | null;
  message: string;
  /** Optional caller-supplied preferences (client-side toggles). */
  preferences?: NotificationPreferences | null;
};

export async function createNotification(input: CreateNotificationInput) {
  if (!shouldDeliverNotification(input.type, input.preferences ?? null)) {
    return null;
  }
  const notification = await db.notification.create({
    data: {
      userId: input.userId,
      actorId: input.actorId ?? null,
      type: input.type,
      entityId: input.entityId ?? null,
      entityType: input.entityType ?? null,
      message: input.message,
    },
    include: {
      actor: { select: { id: true, name: true, username: true, avatarUrl: true } },
    },
  });
  emitNotificationToUser(input.userId, notification);
  return notification;
}

/** Mark one notification as read (only if it belongs to the user). */
export async function markAsRead(id: string, userId: string) {
  const result = await db.notification.updateMany({
    where: { id, userId },
    data: { isRead: true },
  });
  return result.count > 0;
}

/** Mark every unread notification of the user as read; returns the count. */
export async function markAllAsRead(userId: string): Promise<number> {
  const result = await db.notification.updateMany({
    where: { userId, isRead: false },
    data: { isRead: true },
  });
  return result.count;
}

/** Number of unread notifications for the user. */
export async function getUnreadCount(userId: string): Promise<number> {
  return db.notification.count({ where: { userId, isRead: false } });
}

export type GetNotificationsOptions = {
  cursor?: string;
  limit?: number;
  type?: NotificationType;
};

/**
 * Paginated notifications, newest first. Returns `{ items, nextCursor }`;
 * `nextCursor` is the id of the last item, or null when there are no more.
 */
export async function getNotifications(
  userId: string,
  options: GetNotificationsOptions = {}
) {
  const limit = options.limit ?? 20;
  const items = await db.notification.findMany({
    where: {
      userId,
      ...(options.type ? { type: options.type } : {}),
    },
    include: {
      actor: { select: { id: true, name: true, username: true, avatarUrl: true } },
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: limit + 1,
    ...(options.cursor
      ? { cursor: { id: options.cursor }, skip: 1 }
      : {}),
  });
  const hasMore = items.length > limit;
  const page = hasMore ? items.slice(0, limit) : items;
  return {
    items: page,
    nextCursor: hasMore ? page[page.length - 1].id : null,
  };
}

/** Delete one notification (only if it belongs to the user). */
export async function deleteNotification(id: string, userId: string) {
  const result = await db.notification.deleteMany({
    where: { id, userId },
  });
  return result.count > 0;
}
