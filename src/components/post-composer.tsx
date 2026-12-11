"use client";

import { useEffect, useRef, useState } from "react";
import { ImagePlus, Link2, SendHorizonal, X } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/components/ui/use-toast";
import type { FeedPost } from "@/components/feed-types";
import { useLocale } from "@/components/locale-provider";

type MediaDraft = { url: string; type: "IMAGE" | "VIDEO" };

export function PostComposer({
  groupId,
  onPosted,
}: {
  groupId?: string;
  onPosted?: (post: FeedPost) => void;
}) {
  const { t } = useLocale();
  const { toast } = useToast();
  const fileRef = useRef<HTMLInputElement>(null);
  const [content, setContent] = useState("");
  const [linkUrl, setLinkUrl] = useState("");
  const [showLink, setShowLink] = useState(false);
  const [media, setMedia] = useState<MediaDraft[]>([]);
  const [uploading, setUploading] = useState(false);
  const [posting, setPosting] = useState(false);
  const [me, setMe] = useState<{
    name: string | null;
    username: string;
    avatarUrl: string | null;
  } | null>(null);

  // Current user's avatar for the composer header (same endpoint the
  // header menu uses; the composer still works if the fetch fails).
  useEffect(() => {
    let cancelled = false;
    fetch("/api/auth/me")
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { user?: typeof me } | null) => {
        if (!cancelled && data?.user) setMe(data.user);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  async function handleFile(file: File) {
    setUploading(true);
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await fetch("/api/upload", { method: "POST", body: form });
      const data = (await res.json()) as { url?: string; kind?: "IMAGE" | "VIDEO"; error?: string };
      if (!res.ok || !data.url) {
        throw new Error(data.error ?? t("feed.uploadFailedDetail"));
      }
      const url = data.url;
      setMedia((m) => [...m, { url, type: data.kind ?? "IMAGE" }]);
    } catch (e) {
      toast({
        title: t("feed.uploadFailed"),
        description: e instanceof Error ? e.message : undefined,
        variant: "destructive",
      });
    } finally {
      setUploading(false);
    }
  }

  async function submit() {
    if (!content.trim()) return;
    setPosting(true);
    try {
      const url = groupId ? `/api/groups/${groupId}/posts` : "/api/posts";
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          content,
          linkUrl: linkUrl.trim() || undefined,
          media: media.length ? media : undefined,
          groupId,
        }),
      });
      const data = (await res.json()) as { post?: FeedPost; error?: string };
      if (!res.ok || !data.post)
        throw new Error(data.error ?? t("feed.postFailedDetail"));
      setContent("");
      setLinkUrl("");
      setShowLink(false);
      setMedia([]);
      onPosted?.(data.post);
      toast({ title: t("feed.posted") });
    } catch (e) {
      toast({
        title: t("feed.postFailed"),
        description: e instanceof Error ? e.message : undefined,
        variant: "destructive",
      });
    } finally {
      setPosting(false);
    }
  }

  return (
    <Card
      id="post-composer"
      className="overflow-hidden transition-shadow duration-300 focus-within:shadow-lift focus-within:ring-2 focus-within:ring-primary/25"
    >
      <div className="brand-hairline h-1 opacity-80" aria-hidden />
      <CardContent className="space-y-3 p-4 sm:p-5">
        <div className="flex items-start gap-3">
          <Avatar className="mt-1 h-11 w-11 shrink-0 ring-2 ring-primary/20">
            <AvatarImage
              src={me?.avatarUrl ?? undefined}
              alt={me?.username ?? t("common.you")}
            />
            <AvatarFallback>
              {(me?.name?.trim() || me?.username || "?")
                .split(/\s+/)
                .map((w) => w[0])
                .slice(0, 2)
                .join("")
                .toUpperCase()}
            </AvatarFallback>
          </Avatar>
          <Textarea
            placeholder={
              groupId ? t("feed.composerGroupPlaceholder") : t("feed.composerPlaceholder")
            }
            value={content}
            onChange={(e) => setContent(e.target.value)}
            rows={3}
            maxLength={5000}
            className="min-h-[76px] flex-1 resize-none rounded-3xl border-0 bg-muted/70 px-4 py-3 focus-visible:bg-muted/50 focus-visible:ring-2 focus-visible:ring-primary/30"
          />
        </div>
        {showLink && (
          <Input
            dir="ltr"
            placeholder="https://example.com/link"
            value={linkUrl}
            onChange={(e) => setLinkUrl(e.target.value)}
            className="rounded-full"
          />
        )}
        {media.length > 0 && (
          <div className="flex flex-wrap gap-2 ps-14">
            {media.map((m, i) => (
              <div key={m.url} className="relative">
                {m.type === "VIDEO" ? (
                  <video src={m.url} className="h-20 w-20 rounded-2xl object-cover" />
                ) : (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={m.url} alt="" className="h-20 w-20 rounded-2xl object-cover" />
                )}
                <button
                  type="button"
                  aria-label={t("feed.removeMedia")}
                  className="absolute -end-1.5 -top-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-card shadow-lift transition-transform hover:scale-110"
                  onClick={() => setMedia((list) => list.filter((_, j) => j !== i))}
                >
                  <X className="size-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
        <div className="flex flex-wrap items-center gap-2 border-t border-border/60 pt-3">
          <input
            ref={fileRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void handleFile(f);
              e.target.value = "";
            }}
          />
          <Button
            variant="ghost"
            size="sm"
            className="rounded-full bg-emerald-500/10 font-semibold text-emerald-700 hover:bg-emerald-500/20 hover:text-emerald-700 dark:text-emerald-400 dark:hover:text-emerald-300"
            onClick={() => fileRef.current?.click()}
            disabled={uploading}
          >
            <ImagePlus /> {uploading ? t("feed.uploading") : t("feed.photoVideo")}
          </Button>
          <Button
            variant="ghost"
            size="sm"
            aria-pressed={showLink}
            className="rounded-full bg-violet-500/10 font-semibold text-violet-700 hover:bg-violet-500/20 hover:text-violet-700 dark:text-violet-400 dark:hover:text-violet-300"
            onClick={() => setShowLink((v) => !v)}
          >
            <Link2 /> {t("feed.link")}
          </Button>
          {content.length > 0 && (
            <span className="text-xs tabular-nums text-muted-foreground" aria-hidden>
              {content.length}/5000
            </span>
          )}
          <Button
            className="ms-auto min-w-24 rounded-full px-6"
            onClick={submit}
            disabled={posting || !content.trim()}
          >
            {t("common.post")}
            <SendHorizonal className="rtl:-scale-x-100" />
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
