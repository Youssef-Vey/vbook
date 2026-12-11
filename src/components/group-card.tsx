"use client";

import { useState } from "react";
import Link from "next/link";
import { Lock, Users } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useToast } from "@/components/ui/use-toast";
import type { GroupSummary } from "@/components/feed-types";
import { useLocale } from "@/components/locale-provider";

export function GroupCard({
  group,
  onChanged,
}: {
  group: GroupSummary;
  onChanged?: (group: GroupSummary) => void;
}) {
  const { t } = useLocale();
  const { toast } = useToast();
  const [busy, setBusy] = useState(false);
  const [joined, setJoined] = useState(group.myRole !== null);

  async function toggleJoin() {
    setBusy(true);
    try {
      const res = await fetch(`/api/groups/${group.id}/join`, { method: "POST" });
      const data = (await res.json()) as { joined?: boolean; error?: string };
      if (!res.ok) throw new Error(data.error ?? t("groups.joinFailed"));
      setJoined(Boolean(data.joined));
      onChanged?.({
        ...group,
        myRole: data.joined ? "MEMBER" : null,
        memberCount: group.memberCount + (data.joined ? 1 : -1),
      });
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

  return (
    <Card className="transition-all duration-300 hover:-translate-y-0.5 hover:shadow-lift dark:hover:shadow-none">
      <CardHeader className="space-y-1 pb-3">
        <div className="flex min-w-0 items-center gap-2">
          <CardTitle className="min-w-0 flex-1 truncate text-base font-bold">
            <Link href={`/groups/${group.id}`} className="hover:underline">
              {group.name}
            </Link>
          </CardTitle>
          {group.privacy === "PRIVATE" ? (
            <Badge variant="secondary" className="shrink-0"><Lock className="me-1 size-3" /> {t("groups.private")}</Badge>
          ) : (
            <Badge variant="outline" className="shrink-0">{t("groups.public")}</Badge>
          )}
          {group.myRole === "ADMIN" && <Badge className="shrink-0">{t("groups.admin")}</Badge>}
        </div>
        {group.description && (
          <p className="line-clamp-2 text-sm text-muted-foreground">{group.description}</p>
        )}
      </CardHeader>
      <CardContent className="flex flex-wrap items-center justify-between gap-2">
        <p className="flex items-center gap-1 text-sm text-muted-foreground">
          <Users className="size-4" />{" "}
          {t(group.memberCount === 1 ? "groups.membersOne" : "groups.membersOther", {
            count: group.memberCount,
          })}
          {" · "}
          {t(group.postCount === 1 ? "groups.postsOne" : "groups.postsOther", {
            count: group.postCount,
          })}
        </p>
        {group.myRole === "ADMIN" ? (
          <Button size="sm" variant="secondary" asChild>
            <Link href={`/groups/${group.id}`}>{t("groups.manage")}</Link>
          </Button>
        ) : (
          <Button size="sm" variant={joined ? "outline" : "default"} onClick={toggleJoin} disabled={busy}>
            {joined ? t("common.leave") : t("common.join")}
          </Button>
        )}
      </CardContent>
    </Card>
  );
}
