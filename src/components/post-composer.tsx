"use client";

import { useRef, useState } from "react";
import { ImagePlus, Link2, X } from "lucide-react";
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
    <Card className="overflow-hidden">
      <CardContent className="space-y-3 pt-6">
        <Textarea
          placeholder={
            groupId ? t("feed.composerGroupPlaceholder") : t("feed.composerPlaceholder")
          }
          value={content}
          onChange={(e) => setContent(e.target.value)}
          rows={3}
          maxLength={5000}
          className="resize-none rounded-2xl border-0 bg-muted focus-visible:ring-1"
        />
        {showLink && (
          <Input
            dir="ltr"
            placeholder="https://example.com/link"
            value={linkUrl}
            onChange={(e) => setLinkUrl(e.target.value)}
          />
        )}
        {media.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {media.map((m, i) => (
              <div key={m.url} className="relative">
                {m.type === "VIDEO" ? (
                  <video src={m.url} className="h-20 w-20 rounded-md object-cover" />
                ) : (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={m.url} alt="" className="h-20 w-20 rounded-md object-cover" />
                )}
                <button
                  type="button"
                  aria-label={t("feed.removeMedia")}
                  className="absolute -end-1 -top-1 rounded-full bg-background p-0.5 shadow"
                  onClick={() => setMedia((list) => list.filter((_, j) => j !== i))}
                >
                  <X className="size-3" />
                </button>
              </div>
            ))}
          </div>
        )}
        <div className="flex items-center gap-2">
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
            className="rounded-full"
            onClick={() => fileRef.current?.click()}
            disabled={uploading}
          >
            <ImagePlus /> {uploading ? t("feed.uploading") : t("feed.photoVideo")}
          </Button>
          <Button variant="ghost" size="sm" className="rounded-full" onClick={() => setShowLink((v) => !v)}>
            <Link2 /> {t("feed.link")}
          </Button>
          <Button
            className="ms-auto rounded-full"
            onClick={submit}
            disabled={posting || !content.trim()}
          >
            {t("common.post")}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
