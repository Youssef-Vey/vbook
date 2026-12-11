"use client";

import { useCallback, useEffect, useState } from "react";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/components/ui/use-toast";
import { GroupCard } from "@/components/group-card";
import type { GroupSummary } from "@/components/feed-types";
import { useLocale } from "@/components/locale-provider";

export function GroupsClient() {
  const { t } = useLocale();
  const { toast } = useToast();
  const [all, setAll] = useState<GroupSummary[]>([]);
  const [mine, setMine] = useState<GroupSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [privacy, setPrivacy] = useState<"PUBLIC" | "PRIVATE">("PUBLIC");
  const [creating, setCreating] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [allRes, mineRes] = await Promise.all([
        fetch("/api/groups?limit=50"),
        fetch("/api/groups?mine=true&limit=50"),
      ]);
      if (!allRes.ok || !mineRes.ok) throw new Error("load failed");
      const allData = (await allRes.json()) as { groups: GroupSummary[] };
      const mineData = (await mineRes.json()) as { groups: GroupSummary[] };
      setAll(allData.groups);
      setMine(mineData.groups);
    } catch {
      toast({ title: t("groups.couldNotLoad"), variant: "destructive" });
    } finally {
      setLoading(false);
    }
  }, [toast, t]);

  useEffect(() => {
    void load();
  }, [load]);

  async function createGroup() {
    if (!name.trim()) return;
    setCreating(true);
    try {
      const res = await fetch("/api/groups", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          description: description.trim() || undefined,
          privacy,
        }),
      });
      const data = (await res.json()) as { group?: GroupSummary; error?: string };
      if (!res.ok || !data.group) throw new Error(data.error ?? t("groups.createFailed"));
      setName("");
      setDescription("");
      setPrivacy("PUBLIC");
      setAll((prev) => [data.group as GroupSummary, ...prev]);
      setMine((prev) => [data.group as GroupSummary, ...prev]);
      toast({ title: t("groups.created", { name: data.group.name }) });
    } catch (e) {
      toast({
        title: t("groups.couldNotCreate"),
        description: e instanceof Error ? e.message : undefined,
        variant: "destructive",
      });
    } finally {
      setCreating(false);
    }
  }

  function updateGroup(updated: GroupSummary) {
    setAll((prev) => prev.map((g) => (g.id === updated.id ? updated : g)));
    setMine((prev) =>
      updated.myRole
        ? prev.map((g) => (g.id === updated.id ? updated : g))
        : prev.filter((g) => g.id !== updated.id),
    );
  }

  return (
    <div className="mx-auto w-full max-w-3xl space-y-5">
      <h1 className="text-[28px] font-extrabold tracking-tight">{t("common.groups")}</h1>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t("groups.createTitle")}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="space-y-1">
            <Label htmlFor="group-name">{t("groups.nameLabel")}</Label>
            <Input
              id="group-name"
              placeholder={t("groups.namePlaceholder")}
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={100}
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="group-desc">{t("groups.descriptionLabel")}</Label>
            <Textarea
              id="group-desc"
              placeholder={t("groups.descriptionPlaceholder")}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={2}
              maxLength={2000}
            />
          </div>
          <div className="flex items-center gap-3">
            <div className="flex gap-1 rounded-md border p-1">
              {(["PUBLIC", "PRIVATE"] as const).map((p) => (
                <Button
                  key={p}
                  size="sm"
                  variant={privacy === p ? "secondary" : "ghost"}
                  onClick={() => setPrivacy(p)}
                >
                  {p === "PUBLIC" ? t("groups.public") : t("groups.private")}
                </Button>
              ))}
            </div>
            <Button className="ms-auto" onClick={createGroup} disabled={creating || !name.trim()}>
              <Plus /> {t("groups.createGroup")}
            </Button>
          </div>
        </CardContent>
      </Card>

      <Tabs defaultValue="all">
        <TabsList>
          <TabsTrigger value="all">{t("groups.discover")}</TabsTrigger>
          <TabsTrigger value="mine">{t("groups.myGroups", { count: mine.length })}</TabsTrigger>
        </TabsList>
        <TabsContent value="all" className="space-y-3">
          {loading ? (
            <Skeleton className="h-28 w-full" />
          ) : all.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t("groups.noGroupsYet")}</p>
          ) : (
            all.map((g) => <GroupCard key={g.id} group={g} onChanged={updateGroup} />)
          )}
        </TabsContent>
        <TabsContent value="mine" className="space-y-3">
          {loading ? (
            <Skeleton className="h-28 w-full" />
          ) : mine.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t("groups.notMemberYet")}</p>
          ) : (
            mine.map((g) => <GroupCard key={g.id} group={g} onChanged={updateGroup} />)
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}
