"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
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
import { useLocale } from "@/components/locale-provider";
import { formatRelativeTime } from "@/lib/i18n/format";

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
  const { locale, t } = useLocale();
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
        toast({ title: t("groups.couldNotLoadPosts"), variant: "destructive" });
      } finally {
        setLoadingMore(false);
      }
    },
    [groupId, toast, t],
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
      toast({ title: t("groups.couldNotLoadGroup"), variant: "destructive" });
    } finally {
      setLoading(false);
    }
  }, [groupId, loadPosts, toast, t]);

  useEffect(() => {
    void load();
  }, [load]);

  async function toggleJoin() {
    setBusy(true);
    try {
      const res = await fetch(`/api/groups/${groupId}/join`, { method: "POST" });
      const data = (await res.json()) as { joined?: boolean; error?: string };
      if (!res.ok) throw new Error(data.error ?? t("groups.joinFailed"));
      await load();
    } catch (e) {
      toast({
        title: t("groups.couldNotUpdateMembership"),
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
      toast({ title: t("groups.couldNotChangeRole"), variant: "destructive" });
      return;
    }
    setGroup((g) =>
      g
        ? { ...g, members: g.members.map((m) => (m.user.id === memberUserId ? { ...m, role } : m)) }
        : g,
    );
  }

  async function removeMember(memberUserId: string) {
    if (!window.confirm(t("groups.removeMemberConfirm"))) return;
    const res = await fetch(`/api/groups/${groupId}/members/${memberUserId}`, { method: "DELETE" });
    if (!res.ok) {
      toast({ title: t("groups.couldNotRemoveMember"), variant: "destructive" });
      return;
    }
    setGroup((g) =>
      g ? { ...g, members: g.members.filter((m) => m.user.id !== memberUserId), memberCount: g.memberCount - 1 } : g,
    );
  }

  if (loading) {
    return (
      <div className="mx-auto w-full max-w-3xl space-y-5">
        <Skeleton className="h-40 w-full" />
        <Skeleton className="h-48 w-full" />
      </div>
    );
  }
  if (!group) {
    return (
      <p className="mx-auto max-w-3xl text-center text-sm text-muted-foreground">
        {t("groups.notFound")}
      </p>
    );
  }

  const isAdmin = group.myRole === "ADMIN";
  const isMember = group.myRole !== null;

  return (
    <div className="mx-auto w-full max-w-3xl space-y-5">
      <Card>
        <CardHeader>
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <CardTitle className="flex flex-wrap items-center gap-2 break-words text-xl">
                {group.name}
                {group.privacy === "PRIVATE" ? (
                  <Badge variant="secondary"><Lock className="me-1 size-3" /> {t("groups.private")}</Badge>
                ) : (
                  <Badge variant="outline">{t("groups.public")}</Badge>
                )}
              </CardTitle>
              {group.description && (
                <p className="mt-1 text-sm text-muted-foreground">{group.description}</p>
              )}
              <p className="mt-2 flex flex-wrap items-center gap-1 text-xs text-muted-foreground">
                <Users className="size-3" />{" "}
                {t(group.memberCount === 1 ? "groups.membersOne" : "groups.membersOther", {
                  count: group.memberCount,
                })}{" "}
                ·{" "}
                {t(group.postCount === 1 ? "groups.postsOne" : "groups.postsOther", {
                  count: group.postCount,
                })}{" "}
                ·{" "}
                {t("groups.createdBy", {
                  time: formatRelativeTime(group.createdAt, locale),
                  name: group.creator.name ?? group.creator.username,
                })}
              </p>
            </div>
            {isAdmin ? (
              <Badge className="shrink-0"><Shield className="me-1 size-3" /> {t("groups.admin")}</Badge>
            ) : (
              <Button onClick={toggleJoin} disabled={busy} variant={isMember ? "outline" : "default"} className="shrink-0">
                {isMember ? t("groups.leaveGroup") : t("groups.joinGroup")}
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
              {t("groups.noPostsYet")}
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
              {loadingMore ? t("common.loading") : t("groups.loadMore")}
            </Button>
          )}
        </div>

        <Card className="h-fit">
          <CardHeader>
            <CardTitle className="text-base">{t("groups.membersTitle", { count: group.members.length })}</CardTitle>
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
                      <Crown aria-label={t("groups.creator")} className="ms-1 inline size-3 text-amber-500" />
                    )}
                  </p>
                  <p className="text-xs text-muted-foreground"><span dir="ltr">@{m.user.username}</span></p>
                </div>
                {m.role === "ADMIN" ? (
                  <Badge variant="secondary">{t("groups.admin")}</Badge>
                ) : (
                  isAdmin &&
                  m.user.id !== group.creatorId && (
                    <div className="flex gap-1">
                      <Button size="sm" variant="ghost" onClick={() => changeRole(m.user.id, "ADMIN")}>
                        {t("groups.makeAdmin")}
                      </Button>
                      <Button size="sm" variant="ghost" aria-label={t("groups.removeMember")} title={t("groups.removeMember")} onClick={() => removeMember(m.user.id)}>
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
