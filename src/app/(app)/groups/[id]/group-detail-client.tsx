"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { formatDistanceToNow } from "date-fns";
import { Crown, Lock, Shield, Trash2, Users } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/components/ui/use-toast";
import { PostCard } from "@/components/post-card";
import { PostComposer } from "@/components/post-composer";
import { initials, type FeedPost, type GroupSummary, type PublicUser } from "@/components/feed-types";

type GroupMember = {
  user: PublicUser;
  role: "MEMBER" | "ADMIN";
  joinedAt: string;
};

type GroupDetail = GroupSummary & {
  creator: PublicUser;
  members: GroupMember[];
};

export function GroupDetailClient({ groupId, userId }: { groupId: string; userId: string }) {
  const { toast } = useToast();
  const [group, setGroup] = useState<GroupDetail | null>(null);
  const [posts, setPosts] = useState<FeedPost[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(true);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [busy, setBusy] = useState(false);

  const loadPosts = useCallback(
    async (nextCursor: string | null) => {
      setLoadingMore(true);
      try {
        const url = nextCursor
          ? `/api/groups/${groupId}/posts?cursor=${nextCursor}`
          : `/api/groups/${groupId}/posts`;
        const res = await fetch(url);
        if (!res.ok) throw new Error("posts failed");
        const data = (await res.json()) as { posts: FeedPost[]; nextCursor: string | null };
        setPosts((prev) => (nextCursor ? [...prev, ...data.posts] : data.posts));
        setCursor(data.nextCursor);
        setHasMore(data.nextCursor !== null);
      } catch {
        toast({ title: "Could not load group posts", variant: "destructive" });
      } finally {
        setLoadingMore(false);
      }
    },
    [groupId, toast],
  );

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/groups/${groupId}`);
      if (!res.ok) throw new Error("group failed");
      const data = (await res.json()) as { group: GroupDetail };
      setGroup(data.group);
      await loadPosts(null);
    } catch {
      toast({ title: "Could not load this group", variant: "destructive" });
    } finally {
      setLoading(false);
    }
  }, [groupId, loadPosts, toast]);

  useEffect(() => {
    void load();
  }, [load]);

  async function toggleJoin() {
    setBusy(true);
    try {
      const res = await fetch(`/api/groups/${groupId}/join`, { method: "POST" });
      const data = (await res.json()) as { joined?: boolean; error?: string };
      if (!res.ok) throw new Error(data.error ?? "join failed");
      await load();
    } catch (e) {
      toast({
        title: "Could not update membership",
        description: e instanceof Error ? e.message : undefined,
        variant: "destructive",
      });
    } finally {
      setBusy(false);
    }
  }

  async function changeRole(memberUserId: string, role: "MEMBER" | "ADMIN") {
    const res = await fetch(`/api/groups/${groupId}/members/${memberUserId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ role }),
    });
    if (!res.ok) {
      toast({ title: "Could not change member role", variant: "destructive" });
      return;
    }
    setGroup((g) =>
      g
        ? { ...g, members: g.members.map((m) => (m.user.id === memberUserId ? { ...m, role } : m)) }
        : g,
    );
  }

  async function removeMember(memberUserId: string) {
    if (!window.confirm("Remove this member from the group?")) return;
    const res = await fetch(`/api/groups/${groupId}/members/${memberUserId}`, { method: "DELETE" });
    if (!res.ok) {
      toast({ title: "Could not remove member", variant: "destructive" });
      return;
    }
    setGroup((g) =>
      g ? { ...g, members: g.members.filter((m) => m.user.id !== memberUserId), memberCount: g.memberCount - 1 } : g,
    );
  }

  if (loading) {
    return (
      <div className="mx-auto max-w-3xl space-y-4">
        <Skeleton className="h-40 w-full" />
        <Skeleton className="h-48 w-full" />
      </div>
    );
  }
  if (!group) {
    return (
      <p className="mx-auto max-w-3xl text-center text-sm text-muted-foreground">
        This group could not be found, or it is private and you are not a member.
      </p>
    );
  }

  const isAdmin = group.myRole === "ADMIN";
  const isMember = group.myRole !== null;

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <Card>
        <CardHeader>
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <CardTitle className="flex flex-wrap items-center gap-2 break-words text-xl">
                {group.name}
                {group.privacy === "PRIVATE" ? (
                  <Badge variant="secondary"><Lock className="mr-1 size-3" /> Private</Badge>
                ) : (
                  <Badge variant="outline">Public</Badge>
                )}
              </CardTitle>
              {group.description && (
                <p className="mt-1 text-sm text-muted-foreground">{group.description}</p>
              )}
              <p className="mt-2 flex items-center gap-1 text-xs text-muted-foreground">
                <Users className="size-3" /> {group.memberCount} members · {group.postCount} posts · created{" "}
                {formatDistanceToNow(new Date(group.createdAt), { addSuffix: true })} by{" "}
                {group.creator.name ?? group.creator.username}
              </p>
            </div>
            {isAdmin ? (
              <Badge className="shrink-0"><Shield className="mr-1 size-3" /> Admin</Badge>
            ) : (
              <Button onClick={toggleJoin} disabled={busy} variant={isMember ? "outline" : "default"} className="shrink-0">
                {isMember ? "Leave group" : "Join group"}
              </Button>
            )}
          </div>
        </CardHeader>
      </Card>

      {isMember && (
        <PostComposer
          groupId={groupId}
          onPosted={(post) => setPosts((prev) => [post, ...prev])}
        />
      )}

      <div className="grid gap-4 md:grid-cols-[1fr_280px]">
        <div className="space-y-4">
          {posts.length === 0 ? (
            <p className="rounded-lg border bg-card p-6 text-center text-sm text-muted-foreground">
              No posts in this group yet.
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
          {hasMore && posts.length > 0 && (
            <Button variant="outline" className="w-full" onClick={() => loadPosts(cursor)} disabled={loadingMore}>
              {loadingMore ? "Loading…" : "Load more"}
            </Button>
          )}
        </div>

        <Card className="h-fit">
          <CardHeader>
            <CardTitle className="text-base">Members ({group.members.length})</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {group.members.map((m) => (
              <div key={m.user.id} className="flex items-center gap-2">
                <Avatar className="h-8 w-8">
                  <AvatarImage src={m.user.avatarUrl ?? undefined} />
                  <AvatarFallback>{initials(m.user)}</AvatarFallback>
                </Avatar>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">
                    <Link href={`/profile/${m.user.username}`} className="hover:underline">
                      {m.user.name ?? m.user.username}
                    </Link>
                    {m.user.id === group.creatorId && (
                      <Crown className="ml-1 inline size-3 text-amber-500" />
                    )}
                  </p>
                  <p className="text-xs text-muted-foreground">@{m.user.username}</p>
                </div>
                {m.role === "ADMIN" ? (
                  <Badge variant="secondary">Admin</Badge>
                ) : (
                  isAdmin &&
                  m.user.id !== group.creatorId && (
                    <div className="flex gap-1">
                      <Button size="sm" variant="ghost" onClick={() => changeRole(m.user.id, "ADMIN")}>
                        Make admin
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => removeMember(m.user.id)}>
                        <Trash2 className="size-3" />
                      </Button>
                    </div>
                  )
                )}
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
