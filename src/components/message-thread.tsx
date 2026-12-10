"use client";

import { useState } from "react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import type { MessageItem } from "@/lib/messaging";

type MessageThreadProps = {
  messages: MessageItem[];
  currentUserId: string;
  /** Names of users currently typing in this conversation. */
  typingUserNames?: string[];
  /** Whether the socket is connected (polling fallback is active when false). */
  socketConnected?: boolean;
  onSend: (content: string, imageUrl?: string) => Promise<void> | void;
  onDelete?: (messageId: string) => void;
  onReport?: (messageId: string) => void;
  loading?: boolean;
};

function formatTime(iso: string): string {
  return new Date(iso).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function MessageThread({
  messages,
  currentUserId,
  typingUserNames = [],
  socketConnected = false,
  onSend,
  onDelete,
  onReport,
  loading = false,
}: MessageThreadProps) {
  const [content, setContent] = useState("");
  const [imageUrl, setImageUrl] = useState("");
  const [showImageField, setShowImageField] = useState(false);
  const [sending, setSending] = useState(false);

  async function handleSend() {
    const text = content.trim();
    const url = imageUrl.trim();
    if ((!text && !url) || sending) return;
    setSending(true);
    try {
      await onSend(text, url || undefined);
      setContent("");
      setImageUrl("");
      setShowImageField(false);
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="flex h-full flex-col">
      <div className="flex-1 space-y-3 overflow-y-auto p-4">
        {loading ? (
          <p className="text-sm text-muted-foreground">Loading messages…</p>
        ) : messages.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No messages yet — say hello!
          </p>
        ) : (
          messages.map((m) => {
            const mine = m.senderId === currentUserId;
            const deleted = m.deletedAt !== null;
            return (
              <div
                key={m.id}
                className={cn("flex gap-2", mine && "flex-row-reverse")}
              >
                {!mine && (
                  <Avatar className="h-8 w-8 shrink-0">
                    <AvatarImage
                      src={m.sender.avatarUrl ?? undefined}
                      alt={m.sender.name ?? m.sender.username}
                    />
                    <AvatarFallback>
                      {(m.sender.name ?? m.sender.username)
                        .slice(0, 2)
                        .toUpperCase()}
                    </AvatarFallback>
                  </Avatar>
                )}
                <div
                  className={cn(
                    "max-w-[70%] rounded-lg px-3 py-2 text-sm",
                    mine
                      ? "bg-primary text-primary-foreground"
                      : "bg-muted text-foreground"
                  )}
                >
                  {deleted ? (
                    <span className="italic opacity-70">
                      This message was deleted
                    </span>
                  ) : (
                    <>
                      {m.content ? <p className="break-words">{m.content}</p> : null}
                      {m.imageUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={m.imageUrl}
                          alt="Shared image"
                          className="mt-1 max-w-full rounded-md"
                        />
                      ) : null}
                    </>
                  )}
                  <div
                    className={cn(
                      "mt-1 flex items-center gap-2 text-[11px] opacity-70",
                      mine && "justify-end"
                    )}
                  >
                    <span>{formatTime(m.createdAt)}</span>
                    {mine && !deleted && (
                      <span>
                        {m.status === "READ"
                          ? "✓✓ Seen"
                          : m.status === "DELIVERED"
                            ? "✓✓ Delivered"
                            : "✓ Sent"}
                      </span>
                    )}
                  </div>
                  {!deleted && (
                    <div
                      className={cn(
                        "mt-1 flex gap-2 text-[11px]",
                        mine && "justify-end"
                      )}
                    >
                      {mine && onDelete && (
                        <button
                          type="button"
                          className="underline opacity-70 hover:opacity-100"
                          onClick={() => onDelete(m.id)}
                        >
                          Delete
                        </button>
                      )}
                      {!mine && onReport && (
                        <button
                          type="button"
                          className="underline opacity-70 hover:opacity-100"
                          onClick={() => onReport(m.id)}
                        >
                          Report
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })
        )}
        {typingUserNames.length > 0 && (
          <p className="text-xs italic text-muted-foreground">
            {typingUserNames.join(", ")} {typingUserNames.length === 1 ? "is" : "are"} typing…
          </p>
        )}
      </div>

      <div className="border-t p-3">
        {!socketConnected && (
          <p className="mb-2 text-xs text-muted-foreground">
            Realtime is off — messages refresh automatically every few seconds.
          </p>
        )}
        {showImageField && (
          <Input
            className="mb-2"
            placeholder="Image URL (upload via the feed storage helper, then paste the link here)"
            value={imageUrl}
            onChange={(e) => setImageUrl(e.target.value)}
          />
        )}
        <div className="flex gap-2">
          <Textarea
            placeholder="Write a message…"
            value={content}
            rows={1}
            onChange={(e) => setContent(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                void handleSend();
              }
            }}
            className="min-h-10 flex-1 resize-none"
          />
          <Button
            type="button"
            variant="outline"
            onClick={() => setShowImageField((v) => !v)}
            title="Attach an image by URL"
          >
            📷
          </Button>
          <Button type="button" onClick={() => void handleSend()} disabled={sending}>
            Send
          </Button>
        </div>
      </div>
    </div>
  );
}
