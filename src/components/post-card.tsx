"use client";

import { useState } from "react";
import Link from "next/link";
import { formatDistanceToNow } from "date-fns";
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

const REACTIONS = [
  { type: "LIKE", label: "Like", icon: ThumbsUp },
  { type: "LOVE", label: "Love", icon: Heart },
  { type: "HAHA", label: "Haha", icon: Laugh },
  { type: "WOW", label: "Wow", icon: Sparkles },
  { type: "SAD", label: "Sad", icon: Frown },
  { type: "ANGRY", label: "Angry", icon: Angry },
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

  const isOwn = local.author.id === currentUserId;

  function update(next: Partial<FeedPost>) {
    const merged = { ...local, ...next };
    setLocal(merged);
    onUpdated?.(merged);
  }

  async function react(type?: string) {
    const res = await fetch(`/api/posts/${local.id}/like`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(type ? { type } : {}),
    });
    if (!res.ok) {
      toast({ title: "Could not react", variant: "destructive" });
      return;
    }
    const data = (await res.json()) as { reacted: boolean; type: string | null };
    update({
      myReaction: data.reacted ? data.type : null,
      reactionCount: local.reactionCount + (data.reacted ? 1 : -1),
    });
  }

  async function toggleSave() {
    const res = await fetch(`/api/posts/${local.id}/save`, { method: "POST" });
    if (!res.ok) return;
    const data = (await res.json()) as { saved: boolean };
    update({ isSaved: data.saved });
    toast({ title: data.saved ? "Post saved" : "Post removed from saved" });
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
      toast({ title: "Post shared to your feed" });
    } catch {
      toast({ title: "Could not share this post", variant: "destructive" });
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
      toast({ title: "Thanks — this post was reported for review" });
    } catch {
      toast({ title: "Could not report this post", variant: "destructive" });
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
      toast({ title: "Could not save your edit", variant: "destructive" });
    } finally {
      setBusy(false);
    }
  }

  async function deletePost() {
    if (!window.confirm("Delete this post?")) return;
    const res = await fetch(`/api/posts/${local.id}`, { method: "DELETE" });
    if (!res.ok) {
      toast({ title: "Could not delete this post", variant: "destructive" });
      return;
    }
    onDeleted?.(local.id);
  }

  return (
    <Card className="overflow-hidden">
      <CardHeader className="flex flex-row items-start justify-between space-y-0 pb-3">
        <div className="flex min-w-0 items-center gap-3">
          <Avatar className="shrink-0">
            <AvatarImage src={local.author.avatarUrl ?? undefined} />
            <AvatarFallback>{initials(local.author)}</AvatarFallback>
          </Avatar>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Link href={`/profile/${local.author.username}`} className="truncate font-semibold hover:underline">
                {local.author.name ?? local.author.username}
              </Link>
              {local.isAnnouncement && <Badge variant="secondary" className="shrink-0">Announcement</Badge>}
            </div>
            <p className="text-xs text-muted-foreground">
              @{local.author.username}
              {local.group ? (
                <>
                  {" · in "}
                  <Link href={`/groups/${local.group.id}`} className="hover:underline">
                    {local.group.name}
                  </Link>
                </>
              ) : null}
              {" · "}
              {formatDistanceToNow(new Date(local.createdAt), { addSuffix: true })}
            </p>
          </div>
        </div>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" aria-label="Post options">
              <MoreHorizontal />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {isOwn && (
              <>
                <DropdownMenuItem onClick={() => { setEditContent(local.content); setEditing(true); }}>
                  <Pencil className="mr-2" /> Edit
                </DropdownMenuItem>
                <DropdownMenuItem onClick={deletePost} className="text-destructive">
                  <Trash2 className="mr-2" /> Delete
                </DropdownMenuItem>
              </>
            )}
            <DropdownMenuItem onClick={() => setReportOpen(true)}>
              <Flag className="mr-2" /> Report
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </CardHeader>

      <CardContent className="space-y-3">
        {editing ? (
          <div className="space-y-2">
            <Textarea value={editContent} onChange={(e) => setEditContent(e.target.value)} rows={4} />
            <div className="flex gap-2">
              <Button size="sm" onClick={saveEdit} disabled={busy || !editContent.trim()}>
                Save
              </Button>
              <Button size="sm" variant="outline" onClick={() => setEditing(false)}>
                Cancel
              </Button>
            </div>
          </div>
        ) : (
          <p className="whitespace-pre-wrap text-sm leading-relaxed">{local.content}</p>
        )}

        {local.linkUrl && (
          <a
            href={local.linkUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="block truncate rounded-md border bg-muted px-3 py-2 text-sm text-primary hover:underline"
          >
            {local.linkUrl}
          </a>
        )}

        {local.media.length > 0 && (
          <div className="grid gap-2">
            {local.media.map((m) =>
              m.type === "VIDEO" ? (
                <video key={m.id} src={m.url} controls className="max-h-96 w-full rounded-md" />
              ) : (
                // eslint-disable-next-line @next/next/no-img-element
                <img key={m.id} src={m.url} alt="" className="max-h-96 w-full rounded-lg object-cover" />
              ),
            )}
          </div>
        )}

        {/* Action bar wraps on phones: Like + reaction icons on one line,
            Comment / Share / Save drop to the next line instead of
            overflowing the card (the whole row is wider than 390px). */}
        <div className="flex flex-wrap items-center gap-1 border-t pt-2">
          <div className="flex flex-wrap items-center gap-1">
            <Button
              variant={local.myReaction ? "secondary" : "ghost"}
              size="sm"
              className="rounded-full"
              onClick={() => react()}
              aria-label="Like"
            >
              <ThumbsUp className={local.myReaction ? "text-primary" : undefined} />
              {local.myReaction ?? "Like"}
            </Button>
            {REACTIONS.filter((r) => r.type !== "LIKE").map((r) => (
              <Button
                key={r.type}
                variant={local.myReaction === r.type ? "secondary" : "ghost"}
                size="sm"
                title={r.label}
                onClick={() => react(r.type)}
              >
                <r.icon className="size-4" />
              </Button>
            ))}
          </div>
          <span className="text-xs text-muted-foreground">
            {local.reactionCount} reaction{local.reactionCount === 1 ? "" : "s"}
          </span>
          <div className="ml-auto flex items-center gap-1">
            <Button variant="ghost" size="sm" className="rounded-full" onClick={() => setShowComments((v) => !v)}>
              <MessageCircle /> {local.commentCount}
            </Button>
            <Button variant="ghost" size="sm" className="rounded-full" onClick={() => setShareOpen(true)}>
              <Share2 /> Share
            </Button>
            <Button variant={local.isSaved ? "secondary" : "ghost"} size="sm" className="rounded-full" onClick={toggleSave}>
              <Bookmark className={local.isSaved ? "fill-current" : undefined} />
              {local.isSaved ? "Saved" : "Save"}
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
            <DialogTitle>Share this post</DialogTitle>
          </DialogHeader>
          <Textarea
            placeholder="Add something about this post (optional)"
            value={shareText}
            onChange={(e) => setShareText(e.target.value)}
            rows={3}
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setShareOpen(false)}>Cancel</Button>
            <Button onClick={doShare} disabled={busy}>Share</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={reportOpen} onOpenChange={setReportOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Report this post</DialogTitle>
          </DialogHeader>
          <Textarea
            placeholder="Why are you reporting this post?"
            value={reportReason}
            onChange={(e) => setReportReason(e.target.value)}
            rows={3}
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setReportOpen(false)}>Cancel</Button>
            <Button onClick={doReport} disabled={busy || !reportReason.trim()}>Report</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
