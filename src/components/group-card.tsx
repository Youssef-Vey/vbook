"use client";

import { useState } from "react";
import Link from "next/link";
import { Lock, Users } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useToast } from "@/components/ui/use-toast";
import type { GroupSummary } from "@/components/feed-types";

export function GroupCard({
  group,
  onChanged,
}: {
  group: GroupSummary;
  onChanged?: (group: GroupSummary) => void;
}) {
  const { toast } = useToast();
  const [busy, setBusy] = useState(false);
  const [joined, setJoined] = useState(group.myRole !== null);

  async function toggleJoin() {
    setBusy(true);
    try {
      const res = await fetch(`/api/groups/${group.id}/join`, { method: "POST" });
      const data = (await res.json()) as { joined?: boolean; error?: string };
      if (!res.ok) throw new Error(data.error ?? "join failed");
      setJoined(Boolean(data.joined));
      onChanged?.({
        ...group,
        myRole: data.joined ? "MEMBER" : null,
        memberCount: group.memberCount + (data.joined ? 1 : -1),
      });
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

  return (
    <Card>
      <CardHeader className="space-y-1 pb-3">
        <div className="flex min-w-0 items-center gap-2">
          <CardTitle className="min-w-0 flex-1 truncate text-base">
            <Link href={`/groups/${group.id}`} className="hover:underline">
              {group.name}
            </Link>
          </CardTitle>
          {group.privacy === "PRIVATE" ? (
            <Badge variant="secondary" className="shrink-0"><Lock className="mr-1 size-3" /> Private</Badge>
          ) : (
            <Badge variant="outline" className="shrink-0">Public</Badge>
          )}
          {group.myRole === "ADMIN" && <Badge className="shrink-0">Admin</Badge>}
        </div>
        {group.description && (
          <p className="line-clamp-2 text-sm text-muted-foreground">{group.description}</p>
        )}
      </CardHeader>
      <CardContent className="flex flex-wrap items-center justify-between gap-2">
        <p className="flex items-center gap-1 text-sm text-muted-foreground">
          <Users className="size-4" /> {group.memberCount} member{group.memberCount === 1 ? "" : "s"}
          {" · "}
          {group.postCount} post{group.postCount === 1 ? "" : "s"}
        </p>
        {group.myRole === "ADMIN" ? (
          <Button size="sm" variant="secondary" asChild>
            <Link href={`/groups/${group.id}`}>Manage</Link>
          </Button>
        ) : (
          <Button size="sm" variant={joined ? "outline" : "default"} onClick={toggleJoin} disabled={busy}>
            {joined ? "Leave" : "Join"}
          </Button>
        )}
      </CardContent>
    </Card>
  );
}
