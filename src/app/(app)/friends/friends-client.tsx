"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { MessageCircle, Search } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useToast } from "@/components/ui/use-toast";
import {
  FriendRequestCard,
  FriendSuggestionCard,
} from "@/components/friend-request-card";
import { initials, type FriendRequestItem, type PublicUser } from "@/components/feed-types";

type Tab = "received" | "sent" | "friends" | "suggestions";

export function FriendsClient({ userId }: { userId: string }) {
  const router = useRouter();
  const { toast } = useToast();
  const [tab, setTab] = useState<Tab>("received");
  const [received, setReceived] = useState<FriendRequestItem[]>([]);
  const [sent, setSent] = useState<FriendRequestItem[]>([]);
  const [friends, setFriends] = useState<PublicUser[]>([]);
  const [suggestions, setSuggestions] = useState<PublicUser[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<PublicUser[]>([]);
  const [searching, setSearching] = useState(false);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [recRes, sentRes, friendsRes, suggRes] = await Promise.all([
        fetch("/api/friends?type=received&limit=50"),
        fetch("/api/friends?type=sent&limit=50"),
        fetch("/api/friends?type=friends&limit=100"),
        fetch("/api/friends/suggestions?limit=20"),
      ]);
      if (!recRes.ok || !sentRes.ok || !friendsRes.ok || !suggRes.ok) {
        throw new Error("load failed");
      }
      const rec = (await recRes.json()) as { requests: FriendRequestItem[] };
      const snt = (await sentRes.json()) as { requests: FriendRequestItem[] };
      const fr = (await friendsRes.json()) as { friends: PublicUser[] };
      const sg = (await suggRes.json()) as { suggestions: PublicUser[] };
      setReceived(rec.requests);
      setSent(snt.requests);
      setFriends(fr.friends);
      setSuggestions(sg.suggestions);
    } catch {
      toast({ title: "Could not load friends", variant: "destructive" });
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!searchQuery.trim()) {
      setSearchResults([]);
      return;
    }
    setSearching(true);
    const t = setTimeout(async () => {
      try {
        const res = await fetch(`/api/users?q=${encodeURIComponent(searchQuery)}&limit=20`);
        const data = (await res.json()) as { users: PublicUser[] };
        setSearchResults((data.users ?? []).filter((u) => u.id !== userId));
      } catch {
        setSearchResults([]);
      } finally {
        setSearching(false);
      }
    }, 300);
    return () => clearTimeout(t);
  }, [searchQuery, userId]);

  function removeRequest(id: string) {
    setReceived((prev) => prev.filter((r) => r.id !== id));
    setSent((prev) => prev.filter((r) => r.id !== id));
  }

  async function messageFriend(friendId: string) {
    try {
      const res = await fetch("/api/conversations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ recipientId: friendId }),
      });
      if (!res.ok) throw new Error("Could not open the conversation");
      const data = (await res.json()) as { conversation: { id: string } };
      router.push(`/messages?conversationId=${encodeURIComponent(data.conversation.id)}`);
    } catch {
      toast({ title: "Could not open the conversation", variant: "destructive" });
    }
  }

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <h1 className="text-2xl font-bold">Friends</h1>

      <div className="relative">
        <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          className="pl-9"
          placeholder="Search people by name or username…"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
        />
      </div>

      {searchQuery.trim() && (
        <Card>
          <CardContent className="space-y-3 pt-6">
            {searching ? (
              <p className="text-sm text-muted-foreground">Searching…</p>
            ) : searchResults.length === 0 ? (
              <p className="text-sm text-muted-foreground">No people found for “{searchQuery}”.</p>
            ) : (
              searchResults.map((u) => (
                <FriendSuggestionCard key={u.id} user={u} />
              ))
            )}
          </CardContent>
        </Card>
      )}

      <Tabs value={tab} onValueChange={(v) => setTab(v as Tab)}>
        <TabsList className="grid w-full grid-cols-4">
          <TabsTrigger value="received" className="px-1 text-xs sm:px-3 sm:text-sm">Received ({received.length})</TabsTrigger>
          <TabsTrigger value="sent" className="px-1 text-xs sm:px-3 sm:text-sm">Sent ({sent.length})</TabsTrigger>
          <TabsTrigger value="friends" className="px-1 text-xs sm:px-3 sm:text-sm">Friends ({friends.length})</TabsTrigger>
          <TabsTrigger value="suggestions" className="px-1 text-xs sm:px-3 sm:text-sm">Suggestions</TabsTrigger>
        </TabsList>

        <TabsContent value="received" className="space-y-3">
          {loading ? (
            <Skeleton className="h-20 w-full" />
          ) : received.length === 0 ? (
            <p className="text-sm text-muted-foreground">No pending friend requests.</p>
          ) : (
            received.map((r) => (
              <FriendRequestCard
                key={r.id}
                request={r}
                direction="received"
                onResolved={(id) => {
                  removeRequest(id);
                  void load();
                }}
              />
            ))
          )}
        </TabsContent>

        <TabsContent value="sent" className="space-y-3">
          {loading ? (
            <Skeleton className="h-20 w-full" />
          ) : sent.length === 0 ? (
            <p className="text-sm text-muted-foreground">You have no outgoing friend requests.</p>
          ) : (
            sent.map((r) => (
              <FriendRequestCard
                key={r.id}
                request={r}
                direction="sent"
                onResolved={removeRequest}
              />
            ))
          )}
        </TabsContent>

        <TabsContent value="friends" className="space-y-3">
          {loading ? (
            <Skeleton className="h-20 w-full" />
          ) : friends.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              You have no friends yet. Check the Suggestions tab.
            </p>
          ) : (
            friends.map((f) => (
              <Card key={f.id}>
                <CardContent className="flex flex-wrap items-center gap-3 pt-6">
                  <Avatar>
                    <AvatarImage src={f.avatarUrl ?? undefined} />
                    <AvatarFallback>{initials(f)}</AvatarFallback>
                  </Avatar>
                  <div className="min-w-0 flex-1">
                    <Link href={`/profile/${f.username}`} className="font-semibold hover:underline">
                      {f.name ?? f.username}
                    </Link>
                    <p className="truncate text-sm text-muted-foreground">
                      @{f.username}
                      {f.className ? ` · ${f.className}` : ""}
                    </p>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => void messageFriend(f.id)}
                  >
                    <MessageCircle /> Message
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={async () => {
                      const res = await fetch(`/api/friends/${f.id}`, { method: "DELETE" });
                      if (res.ok) setFriends((prev) => prev.filter((x) => x.id !== f.id));
                      else toast({ title: "Could not remove friend", variant: "destructive" });
                    }}
                  >
                    Remove
                  </Button>
                </CardContent>
              </Card>
            ))
          )}
        </TabsContent>

        <TabsContent value="suggestions" className="space-y-3">
          {loading ? (
            <Skeleton className="h-20 w-full" />
          ) : suggestions.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No suggestions right now — add classmates or friends of friends.
            </p>
          ) : (
            suggestions.map((u) => (
              <FriendSuggestionCard
                key={u.id}
                user={u}
                onSent={(id) => setSuggestions((prev) => prev.filter((x) => x.id !== id))}
              />
            ))
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}
