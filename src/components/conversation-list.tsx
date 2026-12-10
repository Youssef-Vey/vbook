"use client";

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import type { ConversationListItem } from "@/lib/messaging";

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

function timeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const minutes = Math.floor(diff / 60000);
  if (minutes < 1) return "now";
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d`;
  return new Date(iso).toLocaleDateString();
}

export function ConversationList({
  conversations,
  selectedId,
  onSelect,
  onlineUserIds = [],
  loading = false,
}: ConversationListProps) {
  if (loading) {
    return (
      <div className="space-y-2 p-2">
        {["a", "b", "c"].map((k) => (
          <div key={k} className="h-16 animate-pulse rounded-md bg-muted" />
        ))}
      </div>
    );
  }
  if (conversations.length === 0) {
    return (
      <p className="p-4 text-sm text-muted-foreground">
        No conversations yet. Start one from a friend&apos;s profile.
      </p>
    );
  }
  return (
    <ul className="divide-y">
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
                "flex w-full items-center gap-3 px-3 py-3 text-left transition-colors hover:bg-accent",
                selectedId === conv.id && "bg-accent"
              )}
            >
              <div className="relative shrink-0">
                <Avatar>
                  <AvatarImage
                    src={other?.avatarUrl ?? undefined}
                    alt={other?.name ?? other?.username ?? "User"}
                  />
                  <AvatarFallback>
                    {other ? initials(other.name, other.username) : "?"}
                  </AvatarFallback>
                </Avatar>
                {isOnline && (
                  <span
                    className="absolute bottom-0 right-0 h-3 w-3 rounded-full border-2 border-background bg-green-500"
                    title="Online"
                  />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="truncate text-sm font-medium">
                    {other?.name ?? other?.username ?? "Unknown user"}
                  </span>
                  <span className="shrink-0 text-xs text-muted-foreground">
                    {timeAgo(last?.createdAt ?? conv.updatedAt)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-sm text-muted-foreground">
                    {last
                      ? last.content
                        ? last.content
                        : last.imageUrl
                          ? "📷 Image"
                          : ""
                      : "No messages yet"}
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
