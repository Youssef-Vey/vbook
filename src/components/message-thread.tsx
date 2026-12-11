"use client";

import { useState } from "react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import type { MessageItem } from "@/lib/messaging";
import { useLocale } from "@/components/locale-provider";
import { formatTime } from "@/lib/i18n/format";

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
  const { locale, t } = useLocale();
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
          <p className="text-sm text-muted-foreground">{t("messages.loadingMessages")}</p>
        ) : messages.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            {t("messages.noMessagesSayHello")}
          </p>
        ) : (
          messages.map((m) => {
            const mine = m.senderId === currentUserId;
            const deleted = m.deletedAt !== null;
            return (
              // flex-row-reverse puts own bubbles on the inline-end side;
              // in RTL the row direction flips, so own/other mirror too.
              <div
                key={m.id}
                className={cn("flex gap-2", mine && "flex-row-reverse")}
              >
                {!mine && (
                  <Avatar className="h-9 w-9 shrink-0 ring-2 ring-primary/15">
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
                    "max-w-[78%] px-4 py-2.5 text-[15px] leading-relaxed shadow-soft dark:shadow-none",
                    mine
                      ? "bg-brand-gradient rounded-3xl rounded-ee-lg text-white"
                      : "rounded-3xl rounded-es-lg bg-card text-foreground ring-1 ring-border/60"
                  )}
                >
                  {deleted ? (
                    <span className="italic opacity-70">
                      {t("messages.deletedMessage")}
                    </span>
                  ) : (
                    <>
                      {m.content ? (
                        <p dir="auto" className="break-words">
                          {m.content}
                        </p>
                      ) : null}
                      {m.imageUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={m.imageUrl}
                          alt={t("messages.sharedImageAlt")}
                          className="mt-1.5 max-w-full rounded-2xl"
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
                    <span>{formatTime(m.createdAt, locale)}</span>
                    {mine && !deleted && (
                      <span>
                        {m.status === "READ"
                          ? t("messages.seen")
                          : m.status === "DELIVERED"
                            ? t("messages.delivered")
                            : t("messages.sent")}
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
                          {t("common.delete")}
                        </button>
                      )}
                      {!mine && onReport && (
                        <button
                          type="button"
                          className="underline opacity-70 hover:opacity-100"
                          onClick={() => onReport(m.id)}
                        >
                          {t("messages.report")}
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
            {typingUserNames.length === 1
              ? t("messages.typingOne", { name: typingUserNames[0] })
              : t("messages.typingOther", {
                  names: typingUserNames.join(", "),
                })}
          </p>
        )}
      </div>

      <div className="border-t p-3">
        {showImageField && (
          <Input
            className="mb-2"
            placeholder={t("messages.imageUrlPlaceholder")}
            value={imageUrl}
            onChange={(e) => setImageUrl(e.target.value)}
          />
        )}
        <div className="flex gap-2">
          <Textarea
            placeholder={t("messages.writePlaceholder")}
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
            title={t("messages.attachImage")}
          >
            📷
          </Button>
          <Button type="button" onClick={() => void handleSend()} disabled={sending}>
            {t("common.send")}
          </Button>
        </div>
      </div>
    </div>
  );
}
