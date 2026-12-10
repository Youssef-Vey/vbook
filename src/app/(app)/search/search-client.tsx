"use client";

import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { Search } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { GroupCard } from "@/components/group-card";
import { PostCard } from "@/components/post-card";
import { initials, type FeedPost, type GroupSummary, type PublicUser } from "@/components/feed-types";

type SearchType = "users" | "posts" | "groups" | "classes";
type ClassResult = { className: string; memberCount: number };

export function SearchClient({ userId }: { userId: string }) {
  const searchParams = useSearchParams();
  // The header search box (and shared links) pass the query as ?q=…
  const [query, setQuery] = useState(searchParams.get("q") ?? "");
  const [debounced, setDebounced] = useState("");
  const [type, setType] = useState<SearchType>("users");
  const [users, setUsers] = useState<PublicUser[]>([]);
  const [posts, setPosts] = useState<FeedPost[]>([]);
  const [groups, setGroups] = useState<GroupSummary[]>([]);
  const [classes, setClasses] = useState<ClassResult[]>([]);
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
          classes?: ClassResult[];
          nextCursor?: string | null;
        };
        if (t === "users") setUsers(data.users ?? []);
        if (t === "groups") setGroups(data.groups ?? []);
        if (t === "classes") setClasses(data.classes ?? []);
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
      setClasses([]);
      return;
    }
    void runSearch(debounced, type);
  }, [debounced, type, runSearch]);

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <h1 className="text-2xl font-bold">Search</h1>
      <div className="relative">
        <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          className="pl-9"
          placeholder="Search people, posts, groups, classes…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          autoFocus
        />
      </div>

      <Tabs value={type} onValueChange={(v) => setType(v as SearchType)}>
        <TabsList className="grid w-full grid-cols-4">
          <TabsTrigger value="users">People</TabsTrigger>
          <TabsTrigger value="posts">Posts</TabsTrigger>
          <TabsTrigger value="groups">Groups</TabsTrigger>
          <TabsTrigger value="classes">Classes</TabsTrigger>
        </TabsList>
      </Tabs>

      {!debounced ? (
        <p className="text-sm text-muted-foreground">
          Try a classmate&apos;s name, a word from a post, a group name, or a class like “AAOC201”.
        </p>
      ) : loading && type !== "posts" ? (
        <Skeleton className="h-24 w-full" />
      ) : type === "users" ? (
        <div className="space-y-3">
          {users.length === 0 ? (
            <p className="text-sm text-muted-foreground">No people found for “{debounced}”.</p>
          ) : (
            users.map((u) => (
              <Card key={u.id}>
                <CardContent className="flex items-center gap-3 pt-6">
                  <Avatar>
                    <AvatarImage src={u.avatarUrl ?? undefined} />
                    <AvatarFallback>{initials(u)}</AvatarFallback>
                  </Avatar>
                  <div className="min-w-0 flex-1">
                    <Link href={`/profile/${u.username}`} className="font-semibold hover:underline">
                      {u.name ?? u.username}
                    </Link>
                    <p className="truncate text-sm text-muted-foreground">
                      @{u.username}
                      {u.className ? ` · ${u.className}` : ""}
                    </p>
                  </div>
                </CardContent>
              </Card>
            ))
          )}
        </div>
      ) : type === "posts" ? (
        <div className="space-y-4">
          {posts.length === 0 && !loading ? (
            <p className="text-sm text-muted-foreground">No posts found for “{debounced}”.</p>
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
              {loading ? "Loading…" : "Load more"}
            </Button>
          )}
        </div>
      ) : type === "groups" ? (
        <div className="space-y-3">
          {groups.length === 0 ? (
            <p className="text-sm text-muted-foreground">No groups found for “{debounced}”.</p>
          ) : (
            groups.map((g) => <GroupCard key={g.id} group={g} />)
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {classes.length === 0 ? (
            <p className="text-sm text-muted-foreground">No classes found for “{debounced}”.</p>
          ) : (
            classes.map((c) => (
              <Card key={c.className}>
                <CardContent className="flex items-center justify-between pt-6">
                  <p className="font-semibold">{c.className}</p>
                  <p className="text-sm text-muted-foreground">
                    {c.memberCount} member{c.memberCount === 1 ? "" : "s"}
                  </p>
                </CardContent>
              </Card>
            ))
          )}
        </div>
      )}
    </div>
  );
}
