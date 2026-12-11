"use client";

import Link from "next/link";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useLocale } from "@/components/locale-provider";
import { formatDateTime } from "@/lib/i18n/format";
import type { TranslationKey } from "@/lib/i18n/dictionaries";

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

const TYPE_LABEL_KEYS: Record<string, TranslationKey> = {
  FRIEND_REQUEST: "notifications.typeFriendRequest",
  FRIEND_ACCEPTED: "notifications.typeFriendAccepted",
  LIKE: "notifications.typeLike",
  COMMENT: "notifications.typeComment",
  REPLY: "notifications.typeReply",
  MESSAGE: "notifications.typeMessage",
  MENTION: "notifications.typeMention",
  GROUP_INVITE: "notifications.typeGroupInvite",
  REPORT: "notifications.typeReport",
};

const REACTION_KEYS: Record<string, TranslationKey> = {
  like: "notifications.reactedLike",
  love: "notifications.reactedLove",
  haha: "notifications.reactedHaha",
  wow: "notifications.reactedWow",
  sad: "notifications.reactedSad",
  angry: "notifications.reactedAngry",
};

export function NotificationItem({
  notification,
  onMarkRead,
  onDelete,
}: NotificationItemProps) {
  const { locale, t } = useLocale();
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
  // Stored messages are English templates written by the API routes
  // ("sent you a friend request", "reacted like to your post",
  // "Diana sent you a message", …). Match them and render the
  // translated fragment after the actor's name; anything unmatched
  // falls back to the stored text as-is.
  const stored = notification.message.trim();
  const reactionMatch =
    /^reacted (like|love|haha|wow|sad|angry) to your post$/.exec(stored);
  const sentMatch = /^(.+) sent you a message$/.exec(stored);
  let fragment: string | null = null;
  let fullMessage: string | null = null;
  if (stored === "sent you a friend request") {
    fragment = t("notifications.sentFriendRequest");
  } else if (stored === "accepted your friend request") {
    fragment = t("notifications.acceptedFriendRequest");
  } else if (stored.startsWith("commented on your post")) {
    fragment = t("notifications.commentedOnPost");
  } else if (stored.startsWith("replied to your comment")) {
    fragment = t("notifications.repliedToComment");
  } else if (reactionMatch) {
    fragment = t(REACTION_KEYS[reactionMatch[1]]);
  } else if (sentMatch) {
    if (actor) {
      fragment = t("notifications.sentMessage");
    } else {
      fullMessage = t("notifications.sentMessageFrom", {
        name: sentMatch[1],
      });
    }
  }
  // MESSAGE bodies already contain the sender's name, so an unmatched
  // one must not get the actor's name prepended a second time.
  const showActorName =
    actor !== null && (fragment !== null || notification.type !== "MESSAGE");

  return (
    <div
      className={cn(
        "flex items-start gap-3 px-4 py-3.5 transition-colors",
        !notification.isRead && "bg-primary/5"
      )}
    >
      {actorHref ? (
        <Link href={actorHref} className="shrink-0" aria-label={t("notifications.profileOf", {
            name: actor?.name ?? actor?.username ?? t("notifications.user"),
          })}>
          <Avatar className="h-10 w-10 ring-2 ring-primary/15">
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
        <Avatar className="h-10 w-10 shrink-0 ring-2 ring-primary/15">
          <AvatarImage src={undefined} alt="VeeBook" />
          <AvatarFallback>VB</AvatarFallback>
        </Avatar>
      )}
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full bg-primary/10 px-2.5 py-0.5 text-[11px] font-bold text-primary">
            {TYPE_LABEL_KEYS[notification.type]
              ? t(TYPE_LABEL_KEYS[notification.type])
              : notification.type}
          </span>
          <span className="text-xs text-muted-foreground">
            {formatDateTime(notification.createdAt, locale)}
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
          {fragment ?? fullMessage ?? notification.message}
        </p>
        <div className="mt-2 flex flex-wrap gap-2">
          {viewHref && (
            <Button type="button" variant="outline" size="sm" asChild>
              <Link href={viewHref}>{t("notifications.view")}</Link>
            </Button>
          )}
          {!notification.isRead && onMarkRead && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onMarkRead(notification.id)}
            >
              {t("notifications.markRead")}
            </Button>
          )}
          {onDelete && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => onDelete(notification.id)}
            >
              {t("common.delete")}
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
