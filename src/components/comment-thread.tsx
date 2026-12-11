"use client";

import { useCallback, useEffect, useState } from "react";
import { CornerDownRight, Trash2 } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/components/ui/use-toast";
import { initials, type FeedComment } from "@/components/feed-types";
import { useLocale } from "@/components/locale-provider";
import { formatRelativeTime } from "@/lib/i18n/format";

function CommentItem({
  comment,
  currentUserId,
  depth,
  onReply,
  onDeleted,
}: {
  comment: FeedComment;
  currentUserId: string;
  depth: number;
  onReply: (parentId: string) => void;
  onDeleted: (id: string) => void;
}) {
  const { locale, t } = useLocale();
  const { toast } = useToast();
  const isOwn = comment.author.id === currentUserId;

  async function deleteComment() {
    const res = await fetch(`/api/comments/${comment.id}`, { method: "DELETE" });
    if (!res.ok) {
      toast({ title: t("feed.deleteCommentFailed"), variant: "destructive" });
      return;
    }
    onDeleted(comment.id);
  }

  return (
    <div className={depth > 0 ? "ms-4 border-s ps-3 sm:ms-8" : ""}>
      <div className="flex gap-2">
        <Avatar className="h-8 w-8">
          <AvatarImage
            src={comment.author.avatarUrl ?? undefined}
            alt={comment.author.name ?? comment.author.username}
          />
          <AvatarFallback>{initials(comment.author)}</AvatarFallback>
        </Avatar>
        <div className="min-w-0 flex-1 rounded-lg bg-muted px-3 py-2">
          <p className="text-xs font-semibold">
            {comment.author.name ?? comment.author.username}
            <span className="ms-2 font-normal text-muted-foreground">
              {formatRelativeTime(comment.createdAt, locale)}
            </span>
          </p>
          <p className="whitespace-pre-wrap text-sm">{comment.content}</p>
        </div>
        <div className="flex flex-col">
          <Button variant="ghost" size="sm" onClick={() => onReply(comment.id)}>
            <CornerDownRight className="rtl:-scale-x-100" /> {t("feed.reply")}
          </Button>
          {isOwn && (
            <Button
              variant="ghost"
              size="sm"
              onClick={deleteComment}
              className="text-destructive"
              aria-label={t("feed.deleteComment")}
              title={t("feed.deleteComment")}
            >
              <Trash2 />
            </Button>
          )}
        </div>
      </div>
      {comment.replies?.map((r) => (
        <CommentItem
          key={r.id}
          comment={r}
          currentUserId={currentUserId}
          depth={depth + 1}
          onReply={onReply}
          onDeleted={onDeleted}
        />
      ))}
    </div>
  );
}

export function CommentThread({
  postId,
  currentUserId,
  onCountChange,
}: {
  postId: string;
  currentUserId: string;
  onCountChange?: (count: number) => void;
}) {
  const { t } = useLocale();
  const { toast } = useToast();
  const [comments, setComments] = useState<FeedComment[]>([]);
  const [loading, setLoading] = useState(true);
  const [draft, setDraft] = useState("");
  const [replyTo, setReplyTo] = useState<string | null>(null);
  const [posting, setPosting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/posts/${postId}/comments?limit=20`);
      if (!res.ok) throw new Error("load failed");
      const data = (await res.json()) as { comments: FeedComment[] };
      setComments(data.comments);
    } catch {
      toast({ title: t("feed.loadCommentsFailed"), variant: "destructive" });
    } finally {
      setLoading(false);
    }
  }, [postId, toast, t]);

  useEffect(() => {
    void load();
  }, [load]);

  function totalCount(list: FeedComment[]): number {
    return list.reduce((n, c) => n + 1 + (c.replies ? totalCount(c.replies) : 0), 0);
  }

  async function submit() {
    if (!draft.trim()) return;
    setPosting(true);
    try {
      const res = await fetch(`/api/posts/${postId}/comments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content: draft, parentId: replyTo ?? undefined }),
      });
      if (!res.ok) throw new Error("post failed");
      const data = (await res.json()) as { comment: FeedComment };
      let next: FeedComment[];
      if (!replyTo) {
        next = [data.comment, ...comments];
      } else {
        const addReply = (list: FeedComment[]): FeedComment[] =>
          list.map((c) =>
            c.id === replyTo
              ? { ...c, replies: [...(c.replies ?? []), data.comment] }
              : { ...c, replies: c.replies ? addReply(c.replies) : c.replies },
          );
        next = addReply(comments);
      }
      setComments(next);
      onCountChange?.(totalCount(next));
      setDraft("");
      setReplyTo(null);
    } catch {
      toast({ title: t("feed.postCommentFailed"), variant: "destructive" });
    } finally {
      setPosting(false);
    }
  }

  function removeComment(id: string) {
    const remove = (list: FeedComment[]): FeedComment[] =>
      list
        .filter((c) => c.id !== id)
        .map((c) => ({ ...c, replies: c.replies ? remove(c.replies) : c.replies }));
    const next = remove(comments);
    setComments(next);
    onCountChange?.(totalCount(next));
  }

  return (
    <div className="space-y-3 border-t pt-3">
      {loading ? (
        <p className="text-sm text-muted-foreground">{t("feed.loadingComments")}</p>
      ) : comments.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t("feed.noComments")}</p>
      ) : (
        comments.map((c) => (
          <CommentItem
            key={c.id}
            comment={c}
            currentUserId={currentUserId}
            depth={0}
            onReply={(parentId) => setReplyTo(parentId)}
            onDeleted={removeComment}
          />
        ))
      )}
      <div className="space-y-2">
        {replyTo && (
          <p className="text-xs text-muted-foreground">
            {t("feed.replyingTo")} ·{" "}
            <button className="underline" onClick={() => setReplyTo(null)}>
              {t("feed.cancelReply")}
            </button>
          </p>
        )}
        <Textarea
          placeholder={t("feed.commentPlaceholder")}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          rows={2}
        />
        <Button size="sm" onClick={submit} disabled={posting || !draft.trim()}>
          {replyTo ? t("feed.reply") : t("common.comment")}
        </Button>
      </div>
    </div>
  );
}
