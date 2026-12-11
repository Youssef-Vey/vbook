"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/components/ui/use-toast";
import { PostCard } from "@/components/post-card";
import { PostComposer } from "@/components/post-composer";
import type { FeedPost } from "@/components/feed-types";
import { useLocale } from "@/components/locale-provider";

export function FeedClient({ userId }: { userId: string }) {
  const { t } = useLocale();
  const { toast } = useToast();
  const [posts, setPosts] = useState<FeedPost[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(true);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const sentinelRef = useRef<HTMLDivElement>(null);

  const load = useCallback(
    async (nextCursor: string | null, initial = false) => {
      if (initial) setLoading(true);
      else setLoadingMore(true);
      try {
        const url = nextCursor ? `/api/posts?cursor=${nextCursor}` : "/api/posts";
        const res = await fetch(url);
        if (!res.ok) throw new Error("feed failed");
        const data = (await res.json()) as { posts: FeedPost[]; nextCursor: string | null };
        setPosts((prev) => (nextCursor ? [...prev, ...data.posts] : data.posts));
        setCursor(data.nextCursor);
        setHasMore(data.nextCursor !== null);
      } catch {
        toast({ title: t("feed.loadFailed"), variant: "destructive" });
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [toast, t],
  );

  useEffect(() => {
    void load(null, true);
  }, [load]);

  useEffect(() => {
    if (window.location.hash === "#composer") {
      const textarea = document.querySelector<HTMLTextAreaElement>(
        "#post-composer textarea",
      );
      textarea?.scrollIntoView({ behavior: "smooth", block: "center" });
      textarea?.focus({ preventScroll: true });
    }
  }, []);

  useEffect(() => {
    const el = sentinelRef.current;
    if (!el || !hasMore) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting && !loadingMore && !loading) {
          void load(cursor);
        }
      },
      { rootMargin: "400px" },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [cursor, hasMore, loading, loadingMore, load]);

  return (
    <div className="mx-auto w-full max-w-[680px] space-y-5">
      <PostComposer
        onPosted={(post) => setPosts((prev) => [post, ...prev])}
      />
      {loading ? (
        <div className="space-y-5" aria-hidden>
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              className="space-y-3 rounded-[1.35rem] border border-border/70 bg-card p-5 shadow-soft dark:shadow-none"
            >
              <div className="flex items-center gap-3">
                <Skeleton className="h-11 w-11 rounded-full" />
                <div className="space-y-2">
                  <Skeleton className="h-3.5 w-32" />
                  <Skeleton className="h-3 w-20" />
                </div>
              </div>
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-3/4" />
              <Skeleton className="h-44 w-full rounded-3xl" />
            </div>
          ))}
        </div>
      ) : posts.length === 0 ? (
        <div className="rounded-[1.35rem] border border-dashed border-primary/30 bg-card px-6 py-12 text-center shadow-soft dark:shadow-none">
          <span className="bg-brand-gradient mx-auto flex h-14 w-14 items-center justify-center rounded-2xl text-white shadow-glow">
            <Sparkles className="h-7 w-7" />
          </span>
          <p className="mx-auto mt-4 max-w-sm text-sm leading-relaxed text-muted-foreground">
            {t("feed.empty")}
          </p>
        </div>
      ) : (
        posts.map((post) => (
          <PostCard
            key={post.id}
            post={post}
            currentUserId={userId}
            onDeleted={(id) => setPosts((prev) => prev.filter((p) => p.id !== id))}
            onUpdated={(updated) =>
              setPosts((prev) => prev.map((p) => (p.id === updated.id ? updated : p)))
            }
          />
        ))
      )}
      <div ref={sentinelRef} />
      {hasMore && !loading && (
        <Button
          variant="outline"
          className="h-12 w-full rounded-full font-bold"
          onClick={() => load(cursor)}
          disabled={loadingMore}
        >
          {loadingMore ? t("common.loading") : t("feed.loadMore")}
        </Button>
      )}
    </div>
  );
}
