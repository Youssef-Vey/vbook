"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Angry,
  Bookmark,
  Flag,
  Frown,
  Heart,
  Laugh,
  MessageCircle,
  MoreHorizontal,
  Pencil,
  Share2,
  Sparkles,
  ThumbsUp,
  Trash2,
} from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/components/ui/use-toast";
import { CommentThread } from "@/components/comment-thread";
import { initials, type FeedPost } from "@/components/feed-types";
import { useLocale } from "@/components/locale-provider";
import { formatRelativeTime } from "@/lib/i18n/format";

/**
 * The six existing reaction types with their signature colours.
 * Mechanics are unchanged (POST /api/posts/:id/like toggles/switches);
 * only the presentation is richer.
 */
const REACTIONS = [
  {
    type: "LIKE",
    labelKey: "common.like",
    icon: ThumbsUp,
    color: "text-blue-600 dark:text-blue-400",
    activeBg: "bg-blue-500/15",
  },
  {
    type: "LOVE",
    labelKey: "feed.reactionLove",
    icon: Heart,
    color: "text-rose-500",
    activeBg: "bg-rose-500/15",
  },
  {
    type: "HAHA",
    labelKey: "feed.reactionHaha",
    icon: Laugh,
    color: "text-amber-500",
    activeBg: "bg-amber-500/15",
  },
  {
    type: "WOW",
    labelKey: "feed.reactionWow",
    icon: Sparkles,
    color: "text-violet-500",
    activeBg: "bg-violet-500/15",
  },
  {
    type: "SAD",
    labelKey: "feed.reactionSad",
    icon: Frown,
    color: "text-sky-500",
    activeBg: "bg-sky-500/15",
  },
  {
    type: "ANGRY",
    labelKey: "feed.reactionAngry",
    icon: Angry,
    color: "text-orange-600 dark:text-orange-400",
    activeBg: "bg-orange-500/15",
  },
] as const;

export function PostCard({
  post,
  currentUserId,
  onDeleted,
  onUpdated,
}: {
  post: FeedPost;
  currentUserId: string;
  onDeleted?: (id: string) => void;
  onUpdated?: (post: FeedPost) => void;
}) {
  const { locale, t } = useLocale();
  const { toast } = useToast();
  const [local, setLocal] = useState(post);
  const [showComments, setShowComments] = useState(false);
  const [editing, setEditing] = useState(false);
  const [editContent, setEditContent] = useState(post.content);
  const [shareOpen, setShareOpen] = useState(false);
  const [shareText, setShareText] = useState("");
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState("");
  const [busy, setBusy] = useState(false);
  // Reaction type to play the pop animation on (set on click).
  const [popType, setPopType] = useState<string | null>(null);

  const isOwn = local.author.id === currentUserId;

  function update(next: Partial<FeedPost>) {
    const merged = { ...local, ...next };
    setLocal(merged);
    onUpdated?.(merged);
  }

  async function react(type?: string) {
    setPopType(type ?? "LIKE");
    const hadReaction = local.myReaction !== null;
    const res = await fetch(`/api/posts/${local.id}/like`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(type ? { type } : {}),
    });
    if (!res.ok) {
      toast({ title: t("feed.reactFailed"), variant: "destructive" });
      return;
    }
    const data = (await res.json()) as { reacted: boolean; type: string | null };
    update({
      myReaction: data.reacted ? data.type : null,
      // Switching reaction type keeps the count; only adding the first
      // reaction increments and removing it decrements.
      reactionCount:
        local.reactionCount + (data.reacted ? (hadReaction ? 0 : 1) : -1),
    });
  }

  async function toggleSave() {
    const res = await fetch(`/api/posts/${local.id}/save`, { method: "POST" });
    if (!res.ok) return;
    const data = (await res.json()) as { saved: boolean };
    update({ isSaved: data.saved });
    toast({ title: data.saved ? t("feed.postSaved") : t("feed.postUnsaved") });
  }

  async function doShare() {
    setBusy(true);
    try {
      const res = await fetch(`/api/posts/${local.id}/share`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content: shareText || undefined }),
      });
      if (!res.ok) throw new Error("share failed");
      setShareOpen(false);
      setShareText("");
      toast({ title: t("feed.shared") });
    } catch {
      toast({ title: t("feed.shareFailed"), variant: "destructive" });
    } finally {
      setBusy(false);
    }
  }

  async function doReport() {
    if (!reportReason.trim()) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/posts/${local.id}/report`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: reportReason }),
      });
      if (!res.ok) throw new Error("report failed");
      setReportOpen(false);
      setReportReason("");
      toast({ title: t("feed.reported") });
    } catch {
      toast({ title: t("feed.reportFailed"), variant: "destructive" });
    } finally {
      setBusy(false);
    }
  }

  async function saveEdit() {
    setBusy(true);
    try {
      const res = await fetch(`/api/posts/${local.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content: editContent }),
      });
      if (!res.ok) throw new Error("edit failed");
      const data = (await res.json()) as { post: FeedPost };
      update(data.post);
      setEditing(false);
    } catch {
      toast({ title: t("feed.editFailed"), variant: "destructive" });
    } finally {
      setBusy(false);
    }
  }

  async function deletePost() {
    if (!window.confirm(t("feed.deletePostConfirm"))) return;
    const res = await fetch(`/api/posts/${local.id}`, { method: "DELETE" });
    if (!res.ok) {
      toast({ title: t("feed.deleteFailed"), variant: "destructive" });
      return;
    }
    onDeleted?.(local.id);
  }

  return (
    <Card className="animate-rise-in overflow-hidden transition-shadow duration-300 hover:shadow-lift dark:hover:shadow-none">
      <CardHeader className="flex flex-row items-start justify-between space-y-0 p-4 pb-3 sm:p-5 sm:pb-3">
        <div className="flex min-w-0 items-center gap-3">
          <span className="bg-brand-gradient shrink-0 rounded-full p-[2.5px]">
            <Avatar className="h-11 w-11 ring-2 ring-card">
            <AvatarImage
              src={local.author.avatarUrl ?? undefined}
              alt={local.author.name ?? local.author.username}
            />
              <AvatarFallback>{initials(local.author)}</AvatarFallback>
            </Avatar>
          </span>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Link href={`/profile/${local.author.username}`} className="truncate text-[15px] font-bold hover:underline">
                {local.author.name ?? local.author.username}
              </Link>
              {local.isAnnouncement && (
                <Badge variant="secondary" className="shrink-0">
                  {t("feed.announcement")}
                </Badge>
              )}
            </div>
            <p className="text-xs text-muted-foreground">
              <bdi dir="ltr">@{local.author.username}</bdi>
              {local.group ? (
                <>
                  {" · "}
                  {t("feed.inGroup")}{" "}
                  <Link href={`/groups/${local.group.id}`} className="hover:underline">
                    <bdi>{local.group.name}</bdi>
                  </Link>
                </>
              ) : null}
              {" · "}
              {formatRelativeTime(local.createdAt, locale)}
            </p>
          </div>
        </div>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              className="h-10 w-10 shrink-0 rounded-full text-muted-foreground"
              aria-label={t("feed.postOptions")}
            >
              <MoreHorizontal />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {isOwn && (
              <>
                <DropdownMenuItem onClick={() => { setEditContent(local.content); setEditing(true); }}>
                  <Pencil className="me-2" /> {t("common.edit")}
                </DropdownMenuItem>
                <DropdownMenuItem onClick={deletePost} className="text-destructive">
                  <Trash2 className="me-2" /> {t("common.delete")}
                </DropdownMenuItem>
              </>
            )}
            <DropdownMenuItem onClick={() => setReportOpen(true)}>
              <Flag className="me-2" /> {t("feed.report")}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </CardHeader>

      <CardContent className="space-y-3.5 px-4 pb-4 sm:px-5 sm:pb-5">
        {editing ? (
          <div className="space-y-2">
            <Textarea value={editContent} onChange={(e) => setEditContent(e.target.value)} rows={4} />
            <div className="flex gap-2">
              <Button size="sm" onClick={saveEdit} disabled={busy || !editContent.trim()}>
                {t("common.save")}
              </Button>
              <Button size="sm" variant="outline" onClick={() => setEditing(false)}>
                {t("common.cancel")}
              </Button>
            </div>
          </div>
        ) : (
          <p className="whitespace-pre-wrap text-[15px] leading-relaxed">{local.content}</p>
        )}

        {local.linkUrl && (
          <a
            href={local.linkUrl}
            target="_blank"
            rel="noopener noreferrer"
            dir="ltr"
            className="block truncate rounded-2xl border border-primary/20 bg-primary/5 px-4 py-3 text-start text-sm font-medium text-primary transition-colors hover:bg-primary/10 hover:underline"
          >
            {local.linkUrl}
          </a>
        )}

        {local.media.length > 0 && (
          <div className="grid gap-2">
            {local.media.map((m) =>
              m.type === "VIDEO" ? (
                <video key={m.id} src={m.url} controls className="max-h-[28rem] w-full rounded-3xl border border-border/50 bg-black/5 object-cover" />
              ) : (
                // eslint-disable-next-line @next/next/no-img-element
                <img key={m.id} src={m.url} alt="" loading="lazy" className="max-h-[28rem] w-full rounded-3xl border border-border/50 object-cover" />
              ),
            )}
          </div>
        )}

        {/*
          Action bar: reaction cluster (Like + the five other existing
          reactions, each with its signature colour and a pop animation
          on tap) and Comment / Share / Save pills. Wraps on phones so
          nothing overflows the card at 390px.
        */}
        <div className="flex flex-wrap items-center gap-x-2 gap-y-2 border-t border-border/60 pt-3">
          <div className="flex items-center gap-0.5 rounded-full bg-muted/70 p-1">
            <Button
              variant="ghost"
              size="sm"
              aria-pressed={local.myReaction !== null}
              className={`h-10 rounded-full px-3 font-bold hover:bg-card ${
                local.myReaction
                  ? (REACTIONS.find((r) => r.type === local.myReaction)
                      ?.color ?? "text-primary")
                  : "text-muted-foreground"
              }`}
              onClick={() => react()}
              aria-label={t("common.like")}
            >
              {(() => {
                const Active =
                  REACTIONS.find((r) => r.type === local.myReaction) ??
                  REACTIONS[0];
                const Icon = Active.icon;
                return (
                  <Icon
                    key={popType ?? "idle"}
                    className={`size-5 ${
                      popType === Active.type ? "animate-reaction-pop" : ""
                    } ${local.myReaction === "LOVE" ? "fill-current" : ""}`}
                  />
                );
              })()}
              {t(
                REACTIONS.find((r) => r.type === local.myReaction)?.labelKey ??
                  "common.like",
              )}
            </Button>
            {REACTIONS.filter((r) => r.type !== "LIKE").map((r) => (
              <Button
                key={r.type}
                variant="ghost"
                size="sm"
                aria-pressed={local.myReaction === r.type}
                title={t(r.labelKey)}
                aria-label={t(r.labelKey)}
                onClick={() => react(r.type)}
                className={`h-10 w-10 rounded-full p-0 hover:bg-card ${r.color} ${
                  local.myReaction === r.type ? `${r.activeBg} shadow-soft` : ""
                }`}
              >
                <r.icon
                  key={popType === r.type ? "pop" : "idle"}
                  className={`size-5 ${
                    popType === r.type ? "animate-reaction-pop" : ""
                  } ${
                    r.type === "LOVE" && local.myReaction === "LOVE"
                      ? "fill-current"
                      : ""
                  }`}
                />
              </Button>
            ))}
          </div>
          <span className="text-xs font-semibold tabular-nums text-muted-foreground">
            {t(local.reactionCount === 1 ? "feed.reactionsOne" : "feed.reactionsOther", {
              count: local.reactionCount,
            })}
          </span>
          <div className="ms-auto flex items-center gap-1.5">
            <Button
              variant="ghost"
              size="sm"
              aria-expanded={showComments}
              className={`h-10 rounded-full px-3 font-semibold hover:bg-primary/10 hover:text-primary ${
                showComments ? "bg-primary/10 text-primary" : "text-muted-foreground"
              }`}
              onClick={() => setShowComments((v) => !v)}
              aria-label={t(
                local.commentCount === 1 ? "feed.commentsOne" : "feed.commentsOther",
                { count: local.commentCount },
              )}
            >
              <MessageCircle className="size-5" />
              <span className="tabular-nums">{local.commentCount}</span>
            </Button>
            <Button
              variant="ghost"
              size="sm"
              className="h-10 rounded-full px-3 font-semibold text-muted-foreground hover:bg-violet-500/10 hover:text-violet-600 dark:hover:text-violet-400"
              onClick={() => setShareOpen(true)}
            >
              <Share2 className="size-5" /> {t("common.share")}
            </Button>
            <Button
              variant="ghost"
              size="sm"
              aria-pressed={local.isSaved}
              className={`h-10 rounded-full px-3 font-semibold hover:bg-amber-500/10 hover:text-amber-600 dark:hover:text-amber-400 ${
                local.isSaved
                  ? "bg-amber-500/10 text-amber-600 dark:text-amber-400"
                  : "text-muted-foreground"
              }`}
              onClick={toggleSave}
            >
              <Bookmark className={`size-5 ${local.isSaved ? "fill-current" : ""}`} />
              {local.isSaved ? t("feed.saved") : t("common.save")}
            </Button>
          </div>
        </div>

        {showComments && (
          <CommentThread
            postId={local.id}
            currentUserId={currentUserId}
            onCountChange={(n) => update({ commentCount: n })}
          />
        )}
      </CardContent>

      <Dialog open={shareOpen} onOpenChange={setShareOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("feed.shareTitle")}</DialogTitle>
          </DialogHeader>
          <Textarea
            placeholder={t("feed.sharePlaceholder")}
            value={shareText}
            onChange={(e) => setShareText(e.target.value)}
            rows={3}
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setShareOpen(false)}>
              {t("common.cancel")}
            </Button>
            <Button onClick={doShare} disabled={busy}>
              {t("common.share")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={reportOpen} onOpenChange={setReportOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("feed.reportTitle")}</DialogTitle>
          </DialogHeader>
          <Textarea
            placeholder={t("feed.reportPlaceholder")}
            value={reportReason}
            onChange={(e) => setReportReason(e.target.value)}
            rows={3}
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setReportOpen(false)}>
              {t("common.cancel")}
            </Button>
            <Button onClick={doReport} disabled={busy || !reportReason.trim()}>
              {t("feed.report")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
