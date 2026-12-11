"use client";

import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { GroupCard } from "@/components/group-card";
import { FriendSuggestionCard } from "@/components/friend-request-card";
import { PostCard } from "@/components/post-card";
import { type FeedPost, type GroupSummary, type PublicUser } from "@/components/feed-types";
import { useLocale } from "@/components/locale-provider";

type SearchType = "users" | "posts" | "groups";

export function SearchClient({ userId }: { userId: string }) {
  const { t } = useLocale();
  const searchParams = useSearchParams();
  // The header search box (and shared links) pass the query as ?q=…
  const [query, setQuery] = useState(searchParams.get("q") ?? "");
  const [debounced, setDebounced] = useState("");
  const [type, setType] = useState<SearchType>("users");
  const [users, setUsers] = useState<PublicUser[]>([]);
  const [posts, setPosts] = useState<FeedPost[]>([]);
  const [groups, setGroups] = useState<GroupSummary[]>([]);
  const [postCursor, setPostCursor] = useState<string | null>(null);
  const [hasMorePosts, setHasMorePosts] = useState(false);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => setDebounced(query.trim()), 300);
    return () => clearTimeout(t);
  }, [query]);

  const runSearch = useCallback(
    async (q: string, t: SearchType, cursor: string | null = null) => {
      if (!q) return;
      setLoading(true);
      try {
        const url = `/api/search?q=${encodeURIComponent(q)}&type=${t}&limit=20${cursor ? `&cursor=${cursor}` : ""}`;
        const res = await fetch(url);
        if (!res.ok) throw new Error("search failed");
        const data = (await res.json()) as {
          users?: PublicUser[];
          posts?: FeedPost[];
          groups?: GroupSummary[];
          nextCursor?: string | null;
        };
        if (t === "users") setUsers(data.users ?? []);
        if (t === "groups") setGroups(data.groups ?? []);
        if (t === "posts") {
          setPosts((prev) => (cursor ? [...prev, ...(data.posts ?? [])] : (data.posts ?? [])));
          setPostCursor(data.nextCursor ?? null);
          setHasMorePosts(data.nextCursor !== null);
        }
      } finally {
        setLoading(false);
      }
    },
    [],
  );

  useEffect(() => {
    if (!debounced) {
      setUsers([]);
      setPosts([]);
      setGroups([]);
      return;
    }
    void runSearch(debounced, type);
  }, [debounced, type, runSearch]);

  return (
    <div className="mx-auto w-full max-w-2xl space-y-5">
      <h1 className="text-[28px] font-extrabold tracking-tight">{t("common.search")}</h1>
      <div className="relative">
        <Search className="absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          className="ps-9"
          placeholder={t("search.placeholder")}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          autoFocus
        />
      </div>

      <Tabs value={type} onValueChange={(v) => setType(v as SearchType)}>
        <TabsList className="grid w-full grid-cols-3">
          <TabsTrigger value="users" className="px-1 text-xs sm:px-3 sm:text-sm">{t("search.people")}</TabsTrigger>
          <TabsTrigger value="posts" className="px-1 text-xs sm:px-3 sm:text-sm">{t("search.posts")}</TabsTrigger>
          <TabsTrigger value="groups" className="px-1 text-xs sm:px-3 sm:text-sm">{t("common.groups")}</TabsTrigger>
        </TabsList>
      </Tabs>

      {!debounced ? (
        <p className="text-sm text-muted-foreground">
          {t("search.hint")}
        </p>
      ) : loading && type !== "posts" ? (
        <Skeleton className="h-24 w-full" />
      ) : type === "users" ? (
        <div className="space-y-3">
          {users.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t("search.noPeople", { query: debounced })}</p>
          ) : (
            // Same card as the Friends page suggestions: profile link +
            // a working Add Friend button (a found user you cannot act
            // on is a dead end).
            users.map((u) => <FriendSuggestionCard key={u.id} user={u} />)
          )}
        </div>
      ) : type === "posts" ? (
        <div className="space-y-4">
          {posts.length === 0 && !loading ? (
            <p className="text-sm text-muted-foreground">{t("search.noPosts", { query: debounced })}</p>
          ) : (
            posts.map((p) => (
              <PostCard
                key={p.id}
                post={p}
                currentUserId={userId}
                onDeleted={(id) => setPosts((prev) => prev.filter((x) => x.id !== id))}
                onUpdated={(updated) =>
                  setPosts((prev) => prev.map((x) => (x.id === updated.id ? updated : x)))
                }
              />
            ))
          )}
          {hasMorePosts && (
            <Button
              variant="outline"
              className="w-full"
              onClick={() => runSearch(debounced, "posts", postCursor)}
              disabled={loading}
            >
              {loading ? t("common.loading") : t("search.loadMore")}
            </Button>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {groups.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t("search.noGroups", { query: debounced })}</p>
          ) : (
            groups.map((g) => <GroupCard key={g.id} group={g} />)
          )}
        </div>
      )}
    </div>
  );
}
