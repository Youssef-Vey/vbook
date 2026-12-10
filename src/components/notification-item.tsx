"use client";

import Link from "next/link";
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
  const actorHref = actor ? `/profile/${actor.username}` : null;
  // Where "View" goes. MESSAGE notifications carry a message id (not a
  // conversation id), so they open the messages list; friend requests open
  // the Friends page where they can be answered; likes/comments have no
  // post page, so they open the actor's profile.
  const viewHref =
    notification.type === "FRIEND_REQUEST" ||
    notification.type === "FRIEND_ACCEPTED"
      ? "/friends"
      : notification.type === "MESSAGE"
        ? "/messages"
        : notification.type === "GROUP_INVITE"
          ? "/groups"
          : actorHref;
  // MESSAGE bodies already contain the sender's name
  // ("Diana sent you a message"); every other type is a bare fragment
  // ("sent you a friend request") that needs the actor's name in front.
  const showActorName =
    notification.type !== "MESSAGE" && actor !== null;

  return (
    <div
      className={cn(
        "flex items-start gap-3 px-4 py-3",
        !notification.isRead && "bg-accent/50"
      )}
    >
      {actorHref ? (
        <Link href={actorHref} className="shrink-0" aria-label={`${actor?.name ?? actor?.username ?? "User"}'s profile`}>
          <Avatar className="h-9 w-9">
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
        </Link>
      ) : (
        <Avatar className="h-9 w-9 shrink-0">
          <AvatarImage src={undefined} alt="VeeBook" />
          <AvatarFallback>VB</AvatarFallback>
        </Avatar>
      )}
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span className="rounded-full bg-secondary px-2 py-0.5 text-[11px] font-medium text-secondary-foreground">
            {TYPE_LABELS[notification.type] ?? notification.type}
          </span>
          <span className="text-xs text-muted-foreground">
            {new Date(notification.createdAt).toLocaleString()}
          </span>
        </div>
        <p className="mt-1 text-sm">
          {showActorName && actorHref ? (
            <>
              <Link href={actorHref} className="font-semibold hover:underline">
                {actor?.name ?? actor?.username}
              </Link>{" "}
            </>
          ) : null}
          {notification.message}
        </p>
        <div className="mt-2 flex gap-2">
          {viewHref && (
            <Button type="button" variant="outline" size="sm" asChild>
              <Link href={viewHref}>View</Link>
            </Button>
          )}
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
