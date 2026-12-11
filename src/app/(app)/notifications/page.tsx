"use client";

import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  NotificationItem,
  type NotificationItemData,
} from "@/components/notification-item";
import {
  DEFAULT_NOTIFICATION_PREFERENCES,
  loadNotificationPreferences,
  saveNotificationPreferences,
  type NotificationPreferences,
} from "@/lib/validations/notifications";
import { useLocale } from "@/components/locale-provider";
import type { TranslationKey } from "@/lib/i18n/dictionaries";

const FILTERS: { value: string; labelKey: TranslationKey }[] = [
  { value: "all", labelKey: "notifications.filterAll" },
  { value: "MESSAGE", labelKey: "common.messages" },
  { value: "FRIEND_REQUEST", labelKey: "notifications.friendRequests" },
  { value: "LIKE", labelKey: "notifications.likes" },
  { value: "COMMENT", labelKey: "notifications.comments" },
  { value: "MENTION", labelKey: "notifications.mentions" },
  { value: "GROUP_INVITE", labelKey: "notifications.groupInvites" },
];

const PREFERENCE_ROWS: {
  key: keyof NotificationPreferences;
  labelKey: TranslationKey;
}[] = [
  { key: "friendRequest", labelKey: "notifications.friendRequests" },
  { key: "friendAccepted", labelKey: "notifications.prefFriendAccepted" },
  { key: "like", labelKey: "notifications.likes" },
  { key: "comment", labelKey: "notifications.comments" },
  { key: "reply", labelKey: "notifications.prefReplies" },
  { key: "message", labelKey: "notifications.prefDirectMessages" },
  { key: "mention", labelKey: "notifications.mentions" },
  { key: "groupInvite", labelKey: "notifications.groupInvites" },
  { key: "report", labelKey: "notifications.prefReports" },
];

/**
 * /notifications — list with type filter, mark read / mark all read,
 * and per-type preference toggles.
 *
 * PREFERENCES ARE CLIENT-SIDE ONLY in this phase: the database schema
 * has no preferences field, so toggles are stored in localStorage and
 * the server is only asked to validate them (PUT
 * /api/notifications/preferences echoes them back, persisted: false).
 */
export default function NotificationsPage() {
  const { t } = useLocale();
  const [notifications, setNotifications] = useState<NotificationItemData[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [filter, setFilter] = useState<string>("all");
  const [loading, setLoading] = useState(true);
  const [preferences, setPreferences] = useState<NotificationPreferences>(
    DEFAULT_NOTIFICATION_PREFERENCES
  );

  useEffect(() => {
    setPreferences(loadNotificationPreferences());
  }, []);

  const refresh = useCallback(async (type: string) => {
    setLoading(true);
    try {
      const query = type === "all" ? "" : `?type=${encodeURIComponent(type)}`;
      const res = await fetch(`/api/notifications${query}&limit=50`);
      if (!res.ok) return;
      const data: {
        notifications: NotificationItemData[];
        unreadCount: number;
      } = await res.json();
      setNotifications(data.notifications ?? []);
      setUnreadCount(data.unreadCount ?? 0);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh(filter);
  }, [filter, refresh]);

  async function markRead(id: string) {
    await fetch(`/api/notifications/${id}`, { method: "PATCH" });
    setNotifications((prev) =>
      prev.map((n) => (n.id === id ? { ...n, isRead: true } : n))
    );
    setUnreadCount((c) => Math.max(0, c - 1));
  }

  async function deleteNotification(id: string) {
    const res = await fetch(`/api/notifications/${id}`, { method: "DELETE" });
    if (!res.ok) return;
    setNotifications((prev) => prev.filter((n) => n.id !== id));
  }

  async function markAllRead() {
    await fetch("/api/notifications", { method: "PATCH" });
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
    setUnreadCount(0);
  }

  function togglePreference(key: keyof NotificationPreferences) {
    const next = { ...preferences, [key]: !preferences[key] };
    setPreferences(next);
    saveNotificationPreferences(next);
    // Validate server-side (echo only — not persisted, see note above).
    void fetch("/api/notifications/preferences", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(next),
    });
  }

  return (
    <div className="mx-auto w-full max-w-2xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-semibold">
          {t("common.notifications")}{" "}
          {unreadCount > 0 && (
            <span className="text-sm font-normal text-muted-foreground">
              {t("notifications.unread", { count: unreadCount })}
            </span>
          )}
        </h1>
        {unreadCount > 0 && (
          <Button variant="outline" size="sm" onClick={() => void markAllRead()}>
            {t("notifications.markAllRead")}
          </Button>
        )}
      </div>

      <Tabs value={filter} onValueChange={setFilter}>
        {/* TabsList is fixed h-10 by default, which clips wrapped rows —
            these 7 filters wrap on phones, so let the height grow. */}
        <TabsList className="flex h-auto w-full flex-wrap justify-start">
          {FILTERS.map((f) => (
            <TabsTrigger key={f.value} value={f.value}>
              {t(f.labelKey)}
            </TabsTrigger>
          ))}
        </TabsList>
        {FILTERS.map((f) => (
          <TabsContent key={f.value} value={f.value}>
            <Card className="divide-y overflow-hidden">
              {loading ? (
                <p className="p-4 text-sm text-muted-foreground">{t("common.loading")}</p>
              ) : notifications.length === 0 ? (
                <p className="p-4 text-sm text-muted-foreground">
                  {t("notifications.empty")}
                </p>
              ) : (
                notifications.map((n) => (
                  <NotificationItem
                    key={n.id}
                    notification={n}
                    onMarkRead={(id) => void markRead(id)}
                    onDelete={(id) => void deleteNotification(id)}
                  />
                ))
              )}
            </Card>
          </TabsContent>
        ))}
      </Tabs>

      <Card className="p-4">
        <h2 className="mb-1 font-medium">{t("notifications.preferencesTitle")}</h2>
        <p className="mb-3 text-xs text-muted-foreground">
          {t("notifications.preferencesNote")}
        </p>
        <div className="space-y-3">
          {PREFERENCE_ROWS.map((row) => (
            <div key={row.key} className="flex items-center justify-between">
              <span className="text-sm">{t(row.labelKey)}</span>
              <Switch
                checked={preferences[row.key]}
                onCheckedChange={() => togglePreference(row.key)}
                aria-label={t(row.labelKey)}
              />
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
