"use client";

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import type { ConversationListItem } from "@/lib/messaging";
import { useLocale } from "@/components/locale-provider";
import { formatRelativeTime } from "@/lib/i18n/format";

type ConversationListProps = {
  conversations: ConversationListItem[];
  selectedId: string | null;
  onSelect: (conversationId: string) => void;
  /** User ids currently online (from socket presence). */
  onlineUserIds?: string[];
  loading?: boolean;
};

function initials(name: string | null, username: string): string {
  const base = name ?? username;
  return base
    .split(" ")
    .map((w) => w[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

export function ConversationList({
  conversations,
  selectedId,
  onSelect,
  onlineUserIds = [],
  loading = false,
}: ConversationListProps) {
  const { locale, t } = useLocale();
  if (loading) {
    return (
      <div className="space-y-2 p-2">
        {["a", "b", "c"].map((k) => (
          <div key={k} className="animate-shimmer h-16 rounded-3xl bg-muted" />
        ))}
      </div>
    );
  }
  if (conversations.length === 0) {
    return (
      <p className="p-4 text-sm text-muted-foreground">
        {t("messages.noConversations")}
      </p>
    );
  }
  return (
    <ul className="space-y-1 p-1.5">
      {conversations.map((conv) => {
        const other = conv.otherUser;
        const isOnline = other ? onlineUserIds.includes(other.id) : false;
        const last = conv.lastMessage;
        return (
          <li key={conv.id}>
            <button
              type="button"
              onClick={() => onSelect(conv.id)}
              className={cn(
                "flex min-h-[68px] w-full items-center gap-3 rounded-3xl px-3 py-2.5 text-start transition-all hover:bg-accent/70 active:scale-[0.99]",
                selectedId === conv.id && "bg-primary/10 hover:bg-primary/10"
              )}
            >
              <div className="relative shrink-0">
                <Avatar className="h-12 w-12 ring-2 ring-primary/15">
                  <AvatarImage
                    src={other?.avatarUrl ?? undefined}
                    alt={other?.name ?? other?.username ?? t("messages.user")}
                  />
                  <AvatarFallback>
                    {other ? initials(other.name, other.username) : "?"}
                  </AvatarFallback>
                </Avatar>
                {isOnline && (
                  <span
                    className="absolute bottom-0 end-0 h-3.5 w-3.5 rounded-full border-2 border-card bg-emerald-500"
                    title={t("common.online")}
                  />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="truncate text-[15px] font-bold">
                    {other?.name ?? other?.username ?? t("messages.unknownUser")}
                  </span>
                  <span className="shrink-0 text-xs text-muted-foreground">
                    {formatRelativeTime(last?.createdAt ?? conv.updatedAt, locale)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-sm text-muted-foreground">
                    {last
                      ? last.content
                        ? last.content
                        : last.imageUrl
                          ? t("messages.imagePreview")
                          : ""
                      : t("messages.noMessagesYet")}
                  </span>
                  {conv.unreadCount > 0 && (
                    <Badge className="shrink-0">{conv.unreadCount}</Badge>
                  )}
                </div>
              </div>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
