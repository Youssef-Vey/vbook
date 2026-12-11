import type { ReactNode } from "react";
import Link from "next/link";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { getTranslator } from "@/lib/i18n/server";
import { formatDate } from "@/lib/i18n/format";

export interface ProfileCardUser {
  name: string | null;
  username: string;
  avatarUrl: string | null;
  coverUrl: string | null;
  bio: string | null;
  className: string | null;
  department: string | null;
  role: string;
  /** Game points (see /games leaderboard). */
  points?: number;
  createdAt: Date | string;
}

function initials(name: string | null, username: string): string {
  const source = name?.trim() || username;
  return source
    .split(/\s+/)
    .map((w) => w[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

/** Profile header: cover, avatar, bio, branch, counts.
 * `actions` renders next to "Edit profile" — e.g. the friend/message
 * buttons (ProfileActions) on someone else's profile. */
export async function ProfileCard({
  user,
  counts,
  isOwn,
  actions,
}: {
  user: ProfileCardUser;
  counts: { posts: number; friends: number };
  isOwn: boolean;
  actions?: ReactNode;
}) {
  const { locale, t } = await getTranslator();
  const roleLabels: Record<string, string> = {
    SUPER_ADMIN: t("profile.roleSuperAdmin"),
    ADMIN: t("profile.roleAdmin"),
    TEACHER: t("profile.roleTeacher"),
    STUDENT: t("profile.roleStudent"),
    STAFF: t("profile.roleStaff"),
  };
  return (
    <Card className="overflow-hidden shadow-lift dark:shadow-none">
      <div className="relative h-44 bg-muted sm:h-56">
        <div className="pointer-events-none absolute inset-0 z-10 bg-gradient-to-t from-black/25 via-transparent to-transparent" aria-hidden />
        {user.coverUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={user.coverUrl}
            alt={t("profile.coverAlt", { username: user.username })}
            className="h-full w-full object-cover"
          />
        ) : (
          <div className="bg-brand-gradient h-full w-full opacity-90" />
        )}
      </div>
      <CardContent className="pt-0">
        <div className="-mt-10 flex flex-wrap items-end justify-between gap-4">
          <Avatar className="h-24 w-24 shadow-lift ring-4 ring-card sm:h-28 sm:w-28">
            <AvatarImage src={user.avatarUrl ?? undefined} alt={user.username} />
            <AvatarFallback className="text-2xl">
              {initials(user.name, user.username)}
            </AvatarFallback>
          </Avatar>
          <div className="flex flex-wrap items-center gap-2">
            {actions}
            {isOwn ? (
              <Button asChild variant="outline" size="sm" className="rounded-full">
                <Link href="/settings">{t("profile.editProfile")}</Link>
              </Button>
            ) : null}
          </div>
        </div>
        <div className="mt-3">
          <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">{user.name ?? user.username}</h1>
          <p className="text-sm text-muted-foreground"><span dir="ltr">@{user.username}</span></p>
          <div className="mt-2 flex flex-wrap gap-2">
            <Badge variant="secondary">{roleLabels[user.role] ?? user.role}</Badge>
            {user.department ? (
              <Badge variant="outline">{user.department}</Badge>
            ) : null}
            <Badge variant="outline" title={t("profile.gamePoints")}>
              ⭐ {t("common.points", { count: user.points ?? 0 })}
            </Badge>
          </div>
          {user.bio ? <p className="mt-3 whitespace-pre-wrap text-sm">{user.bio}</p> : null}
          <p className="mt-3 text-xs text-muted-foreground">
            {t("profile.joined", { date: formatDate(user.createdAt, locale) })}
          </p>
          <div className="mt-4 flex flex-wrap gap-2.5 text-sm">
            <span className="rounded-full bg-muted/80 px-3.5 py-1.5">
              <strong className="tabular-nums">{counts.friends}</strong>{" "}
              <span className="text-muted-foreground">{t(counts.friends === 1 ? "profile.friendOne" : "profile.friendOther")}</span>
            </span>
            <span className="rounded-full bg-muted/80 px-3.5 py-1.5">
              <strong className="tabular-nums">{counts.posts}</strong>{" "}
              <span className="text-muted-foreground">{t(counts.posts === 1 ? "profile.postOne" : "profile.postOther")}</span>
            </span>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
