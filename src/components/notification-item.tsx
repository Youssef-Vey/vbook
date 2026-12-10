"use client";

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export type NotificationItemData = {
  id: string;
  type: string;
  message: string;
  isRead: boolean;
  createdAt: string;
  entityId: string | null;
  entityType: string | null;
  actor: {
    id: string;
    name: string | null;
    username: string;
    avatarUrl: string | null;
  } | null;
};

type NotificationItemProps = {
  notification: NotificationItemData;
  onMarkRead?: (id: string) => void;
  onDelete?: (id: string) => void;
};

const TYPE_LABELS: Record<string, string> = {
  FRIEND_REQUEST: "Friend request",
  FRIEND_ACCEPTED: "Friend accepted",
  LIKE: "Like",
  COMMENT: "Comment",
  REPLY: "Reply",
  MESSAGE: "Message",
  MENTION: "Mention",
  GROUP_INVITE: "Group invite",
  REPORT: "Report",
};

export function NotificationItem({
  notification,
  onMarkRead,
  onDelete,
}: NotificationItemProps) {
  const actor = notification.actor;
  return (
    <div
      className={cn(
        "flex items-start gap-3 px-4 py-3",
        !notification.isRead && "bg-accent/50"
      )}
    >
      <Avatar className="h-9 w-9 shrink-0">
        <AvatarImage
          src={actor?.avatarUrl ?? undefined}
          alt={actor?.name ?? actor?.username ?? "VeeBook"}
        />
        <AvatarFallback>
          {actor
            ? (actor.name ?? actor.username).slice(0, 2).toUpperCase()
            : "VB"}
        </AvatarFallback>
      </Avatar>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span className="rounded-full bg-secondary px-2 py-0.5 text-[11px] font-medium text-secondary-foreground">
            {TYPE_LABELS[notification.type] ?? notification.type}
          </span>
          <span className="text-xs text-muted-foreground">
            {new Date(notification.createdAt).toLocaleString()}
          </span>
        </div>
        <p className="mt-1 text-sm">{notification.message}</p>
        <div className="mt-2 flex gap-2">
          {!notification.isRead && onMarkRead && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onMarkRead(notification.id)}
            >
              Mark read
            </Button>
          )}
          {onDelete && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => onDelete(notification.id)}
            >
              Delete
            </Button>
          )}
        </div>
      </div>
      {!notification.isRead && (
        <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-primary" />
      )}
    </div>
  );
}
