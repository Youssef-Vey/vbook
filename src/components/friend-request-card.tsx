"use client";

import { useState } from "react";
import Link from "next/link";
import { Check, UserPlus, X } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useToast } from "@/components/ui/use-toast";
import { initials, type FriendRequestItem, type PublicUser } from "@/components/feed-types";
import { useLocale } from "@/components/locale-provider";

export function FriendRequestCard({
  request,
  direction,
  onResolved,
}: {
  request: FriendRequestItem;
  direction: "received" | "sent";
  onResolved?: (id: string) => void;
}) {
  const { t } = useLocale();
  const { toast } = useToast();
  const [busy, setBusy] = useState(false);
  const other = direction === "received" ? request.sender : request.receiver;

  async function act(action: "ACCEPT" | "REJECT" | "CANCEL") {
    setBusy(true);
    try {
      const res = await fetch(`/api/friends/request/${request.id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      if (!res.ok) {
        const data = (await res.json()) as { error?: string };
        throw new Error(data.error ?? t("friends.actionFailed"));
      }
      onResolved?.(request.id);
      toast({
        title:
          action === "ACCEPT"
            ? t("friends.nowFriends", { name: other.name ?? other.username })
            : action === "REJECT"
              ? t("friends.requestDeclined")
              : t("friends.requestCancelled"),
      });
    } catch (e) {
      toast({
        title: t("common.somethingWrong"),
        description: e instanceof Error ? e.message : undefined,
        variant: "destructive",
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="transition-all duration-300 hover:shadow-lift dark:hover:shadow-none">
      <CardContent className="flex flex-wrap items-center gap-3 pt-6">
        <Avatar className="h-12 w-12 shrink-0 ring-2 ring-primary/20">
          <AvatarImage src={other.avatarUrl ?? undefined} />
          <AvatarFallback>{initials(other)}</AvatarFallback>
        </Avatar>
        <div className="min-w-0 flex-1">
          <Link href={`/profile/${other.username}`} className="font-bold hover:underline">
            {other.name ?? other.username}
          </Link>
          <p className="truncate text-sm text-muted-foreground">
            <span dir="ltr">@{other.username}</span>
            {other.className ? ` · ${other.className}` : ""}
          </p>
        </div>
        {direction === "received" ? (
          <div className="flex flex-wrap gap-2">
            <Button size="sm" onClick={() => act("ACCEPT")} disabled={busy}>
              <Check /> {t("friends.accept")}
            </Button>
            <Button size="sm" variant="outline" onClick={() => act("REJECT")} disabled={busy}>
              <X /> {t("friends.decline")}
            </Button>
          </div>
        ) : (
          <Button size="sm" variant="outline" onClick={() => act("CANCEL")} disabled={busy}>
            {t("friends.cancelRequest")}
          </Button>
        )}
      </CardContent>
    </Card>
  );
}

export function FriendSuggestionCard({
  user,
  onSent,
}: {
  user: PublicUser;
  onSent?: (id: string) => void;
}) {
  const { t } = useLocale();
  const { toast } = useToast();
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);

  async function send() {
    setBusy(true);
    try {
      const res = await fetch("/api/friends/request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ receiverId: user.id }),
      });
      if (!res.ok) {
        const data = (await res.json()) as { error?: string };
        throw new Error(data.error ?? t("friends.requestFailed"));
      }
      setSent(true);
      onSent?.(user.id);
    } catch (e) {
      toast({
        title: t("friends.couldNotSendRequest"),
        description: e instanceof Error ? e.message : undefined,
        variant: "destructive",
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <CardContent className="flex flex-wrap items-center gap-3 pt-6">
        <Avatar className="shrink-0">
          <AvatarImage src={user.avatarUrl ?? undefined} />
          <AvatarFallback>{initials(user)}</AvatarFallback>
        </Avatar>
        <div className="min-w-0 flex-1">
          <Link href={`/profile/${user.username}`} className="font-semibold hover:underline">
            {user.name ?? user.username}
          </Link>
          <p className="truncate text-sm text-muted-foreground">
            <span dir="ltr">@{user.username}</span>
            {user.className ? ` · ${user.className}` : ""}
          </p>
        </div>
        <Button size="sm" variant={sent ? "secondary" : "default"} onClick={send} disabled={busy || sent}>
          <UserPlus /> {sent ? t("friends.requestSent") : t("friends.addFriend")}
        </Button>
      </CardContent>
    </Card>
  );
}
