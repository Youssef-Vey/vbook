import { z } from "zod";
import type { NotificationType } from "@prisma/client";

/**
 * Notification validation schemas + preference model.
 *
 * LIMITATION — preferences are client-side only: `prisma/schema.prisma`
 * has no NotificationPreference model and no preferences column on User,
 * and schema.prisma is frozen for this phase, so there is nowhere on the
 * server to persist per-user toggles. The toggles live in the browser
 * (localStorage, see `loadNotificationPreferences` /
 * `saveNotificationPreferences` below) and the server-side
 * `createNotification` only honours a preferences object when the caller
 * passes one in. GET/PUT /api/notifications/preferences validates and
 * echoes the preferences but does not persist them server-side.
 */

/** One boolean toggle per notification type. */
export const notificationPreferencesSchema = z.object({
  friendRequest: z.boolean().default(true),
  friendAccepted: z.boolean().default(true),
  like: z.boolean().default(true),
  comment: z.boolean().default(true),
  reply: z.boolean().default(true),
  message: z.boolean().default(true),
  mention: z.boolean().default(true),
  groupInvite: z.boolean().default(true),
  report: z.boolean().default(true),
});

export type NotificationPreferences = z.infer<
  typeof notificationPreferencesSchema
>;

export const DEFAULT_NOTIFICATION_PREFERENCES: NotificationPreferences = {
  friendRequest: true,
  friendAccepted: true,
  like: true,
  comment: true,
  reply: true,
  message: true,
  mention: true,
  groupInvite: true,
  report: true,
};

/** Map a Prisma NotificationType to its preference key. */
export function preferenceKeyForType(
  type: NotificationType
): keyof NotificationPreferences {
  switch (type) {
    case "FRIEND_REQUEST":
      return "friendRequest";
    case "FRIEND_ACCEPTED":
      return "friendAccepted";
    case "LIKE":
      return "like";
    case "COMMENT":
      return "comment";
    case "REPLY":
      return "reply";
    case "MESSAGE":
      return "message";
    case "MENTION":
      return "mention";
    case "GROUP_INVITE":
      return "groupInvite";
    case "REPORT":
      return "report";
  }
}

/**
 * Pure helper: should a notification of this type be delivered given the
 * user's preferences? Defaults to true when no preferences are supplied.
 */
export function shouldDeliverNotification(
  type: NotificationType,
  preferences?: NotificationPreferences | null
): boolean {
  if (!preferences) return true;
  return preferences[preferenceKeyForType(type)] !== false;
}

const STORAGE_KEY = "vbook:notification-preferences";

/** Client-side: read stored preferences (defaults when nothing is stored). */
export function loadNotificationPreferences(): NotificationPreferences {
  if (typeof window === "undefined" || !window.localStorage) {
    return { ...DEFAULT_NOTIFICATION_PREFERENCES };
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_NOTIFICATION_PREFERENCES };
    const parsed = notificationPreferencesSchema.safeParse(JSON.parse(raw));
    return parsed.success
      ? parsed.data
      : { ...DEFAULT_NOTIFICATION_PREFERENCES };
  } catch {
    return { ...DEFAULT_NOTIFICATION_PREFERENCES };
  }
}

/** Client-side: persist preferences to localStorage. */
export function saveNotificationPreferences(
  preferences: NotificationPreferences
): void {
  if (typeof window === "undefined" || !window.localStorage) return;
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(preferences));
}
