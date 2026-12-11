"use client";

import { useCallback, useEffect, useRef, useState } from "react";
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
    <div className="mx-auto max-w-2xl space-y-4">
      <PostComposer
        onPosted={(post) => setPosts((prev) => [post, ...prev])}
      />
      {loading ? (
        <div className="space-y-4">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-48 w-full" />
          ))}
        </div>
      ) : posts.length === 0 ? (
        <p className="rounded-lg border bg-card p-6 text-center text-sm text-muted-foreground">
          {t("feed.empty")}
        </p>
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
          className="w-full"
          onClick={() => load(cursor)}
          disabled={loadingMore}
        >
          {loadingMore ? t("common.loading") : t("feed.loadMore")}
        </Button>
      )}
    </div>
  );
}
