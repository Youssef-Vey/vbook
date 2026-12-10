"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Bell } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  NotificationItem,
  type NotificationItemData,
} from "@/components/notification-item";

/**
 * Notification bell: unread badge + dropdown with the latest notifications.
 * Polls /api/notifications every 30s (the socket server pushes
 * `notification:new` to the messages page; the bell deliberately stays
 * REST-only so it works on Vercel/serverless too).
 */
export function NotificationBell() {
  const [unreadCount, setUnreadCount] = useState(0);
  const [recent, setRecent] = useState<NotificationItemData[]>([]);
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  const refresh = useCallback(async () => {
    try {
      const res = await fetch("/api/notifications?limit=5");
      if (!res.ok) return;
      const data: {
        notifications: NotificationItemData[];
        unreadCount: number;
      } = await res.json();
      setRecent(data.notifications ?? []);
      setUnreadCount(data.unreadCount ?? 0);
    } catch {
      // Bell is non-critical; a failed poll just leaves the old count.
    }
  }, []);

  useEffect(() => {
    void refresh();
    const timer = setInterval(() => void refresh(), 30000);
    return () => clearInterval(timer);
  }, [refresh]);

  useEffect(() => {
    function onClickOutside(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", onClickOutside);
    return () => document.removeEventListener("mousedown", onClickOutside);
  }, []);

  async function markRead(id: string) {
    await fetch(`/api/notifications/${id}`, { method: "PATCH" });
    void refresh();
  }

  async function markAllRead() {
    await fetch("/api/notifications", { method: "PATCH" });
    void refresh();
  }

  return (
    <div className="relative" ref={ref}>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        aria-label="Notifications"
        onClick={() => setOpen((v) => !v)}
      >
        <Bell className="h-5 w-5" />
        {unreadCount > 0 && (
          <Badge className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full px-1 text-[11px]">
            {unreadCount > 99 ? "99+" : unreadCount}
          </Badge>
        )}
      </Button>
      {open && (
        <div className="absolute right-0 z-50 mt-2 w-80 max-w-[calc(100vw-2rem)] overflow-hidden rounded-md border bg-background shadow-lg">
          <div className="flex items-center justify-between border-b px-4 py-2">
            <span className="text-sm font-medium">Notifications</span>
            <div className="flex gap-2">
              {unreadCount > 0 && (
                <button
                  type="button"
                  className="text-xs text-primary hover:underline"
                  onClick={() => void markAllRead()}
                >
                  Mark all read
                </button>
              )}
              <Link
                href="/notifications"
                className="text-xs text-primary hover:underline"
                onClick={() => setOpen(false)}
              >
                See all
              </Link>
            </div>
          </div>
          {recent.length === 0 ? (
            <p className="p-4 text-sm text-muted-foreground">
              No notifications yet.
            </p>
          ) : (
            <div className="max-h-96 divide-y overflow-y-auto">
              {recent.map((n) => (
                <NotificationItem
                  key={n.id}
                  notification={n}
                  onMarkRead={(id) => void markRead(id)}
                />
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
