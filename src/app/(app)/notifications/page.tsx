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

const FILTERS = [
  { value: "all", label: "All" },
  { value: "MESSAGE", label: "Messages" },
  { value: "FRIEND_REQUEST", label: "Friend requests" },
  { value: "LIKE", label: "Likes" },
  { value: "COMMENT", label: "Comments" },
  { value: "MENTION", label: "Mentions" },
  { value: "GROUP_INVITE", label: "Group invites" },
] as const;

const PREFERENCE_ROWS: {
  key: keyof NotificationPreferences;
  label: string;
}[] = [
  { key: "friendRequest", label: "Friend requests" },
  { key: "friendAccepted", label: "Friend requests accepted" },
  { key: "like", label: "Likes" },
  { key: "comment", label: "Comments" },
  { key: "reply", label: "Replies" },
  { key: "message", label: "Direct messages" },
  { key: "mention", label: "Mentions" },
  { key: "groupInvite", label: "Group invites" },
  { key: "report", label: "Reports" },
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
    <div className="mx-auto max-w-2xl space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold">
          Notifications{" "}
          {unreadCount > 0 && (
            <span className="text-sm font-normal text-muted-foreground">
              ({unreadCount} unread)
            </span>
          )}
        </h1>
        {unreadCount > 0 && (
          <Button variant="outline" size="sm" onClick={() => void markAllRead()}>
            Mark all read
          </Button>
        )}
      </div>

      <Tabs value={filter} onValueChange={setFilter}>
        {/* TabsList is fixed h-10 by default, which clips wrapped rows —
            these 7 filters wrap on phones, so let the height grow. */}
        <TabsList className="flex h-auto w-full flex-wrap justify-start">
          {FILTERS.map((f) => (
            <TabsTrigger key={f.value} value={f.value}>
              {f.label}
            </TabsTrigger>
          ))}
        </TabsList>
        {FILTERS.map((f) => (
          <TabsContent key={f.value} value={f.value}>
            <Card className="divide-y overflow-hidden">
              {loading ? (
                <p className="p-4 text-sm text-muted-foreground">Loading…</p>
              ) : notifications.length === 0 ? (
                <p className="p-4 text-sm text-muted-foreground">
                  No notifications here yet.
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
        <h2 className="mb-1 font-medium">Notification preferences</h2>
        <p className="mb-3 text-xs text-muted-foreground">
          Stored in this browser only — the database has no preferences
          field in this phase, so these toggles don&apos;t sync across
          devices or filter server-side delivery yet.
        </p>
        <div className="space-y-3">
          {PREFERENCE_ROWS.map((row) => (
            <div key={row.key} className="flex items-center justify-between">
              <span className="text-sm">{row.label}</span>
              <Switch
                checked={preferences[row.key]}
                onCheckedChange={() => togglePreference(row.key)}
                aria-label={row.label}
              />
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
