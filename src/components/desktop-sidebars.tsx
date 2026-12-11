"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Bell,
  Gamepad2,
  Home,
  MessageCircle,
  PenLine,
  Search,
  Settings,
  Store,
  Trophy,
  User,
  Users,
  UsersRound,
} from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { formatBadgeCount } from "@/components/nav-badge";
import { useNavCounts, type NavCounts } from "@/hooks/use-nav-counts";
import { useLocale } from "@/components/locale-provider";
import { cn } from "@/lib/utils";

interface MeUser {
  name: string | null;
  username: string;
  avatarUrl: string | null;
  coverUrl?: string | null;
}

interface Leader {
  rank: number;
  userId: string;
  name: string | null;
  username: string;
  avatarUrl: string | null;
  points: number;
}

interface Suggestion {
  id: string;
  name: string | null;
  username: string;
  avatarUrl: string | null;
}

function initials(name: string | null, username: string): string {
  const source = name?.trim() || username || "?";
  return source
    .split(/\s+/)
    .map((w) => w[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

const NAV_LINKS = [
  { href: "/home", labelKey: "common.home", icon: Home },
  { href: "/search", labelKey: "common.search", icon: Search },
  { href: "/friends", labelKey: "common.friends", icon: Users },
  { href: "/groups", labelKey: "common.groups", icon: UsersRound },
  { href: "/messages", labelKey: "common.messages", icon: MessageCircle },
  { href: "/games", labelKey: "common.games", icon: Gamepad2 },
  { href: "/marketplace", labelKey: "common.marketplace", icon: Store },
  { href: "/notifications", labelKey: "common.notifications", icon: Bell },
  { href: "/settings", labelKey: "common.settings", icon: Settings },
] as const;

function countFor(href: string, counts: NavCounts): number {
  if (href === "/friends") return counts.pendingFriendRequests;
  if (href === "/messages") return counts.unreadMessages;
  if (href === "/notifications") return counts.unreadNotifications;
  return 0;
}

/**
 * Desktop left sidebar (≥1024px): profile card, main navigation with
 * the same live badges as the header/bottom nav, and a create-post
 * shortcut that focuses the feed composer. Data comes only from the
 * existing /api/auth/me and /api/games/leaderboard endpoints.
 */
export function LeftSidebar() {
  const { t } = useLocale();
  const pathname = usePathname() ?? "";
  const router = useRouter();
  const counts = useNavCounts();
  const [me, setMe] = useState<MeUser | null>(null);
  const [myPoints, setMyPoints] = useState<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    const load = () => {
      fetch("/api/auth/me")
        .then((r) => (r.ok ? r.json() : null))
        .then((data: { user?: MeUser } | null) => {
          if (!cancelled && data?.user) setMe(data.user);
        })
        .catch(() => undefined);
    };
    load();
    window.addEventListener("veebook:profile-updated", load);
    fetch("/api/games/leaderboard")
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { me?: { points: number } } | null) => {
        if (!cancelled && data?.me) setMyPoints(data.me.points);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
      window.removeEventListener("veebook:profile-updated", load);
    };
  }, []);

  function createPost() {
    const textarea = document.querySelector<HTMLTextAreaElement>(
      "#post-composer textarea",
    );
    if (pathname === "/home" && textarea) {
      textarea.scrollIntoView({ behavior: "smooth", block: "center" });
      textarea.focus({ preventScroll: true });
    } else {
      router.push("/home#composer");
    }
  }

  const profileHref = me ? `/profile/${me.username}` : "/login";

  return (
    <div className="space-y-4">
      <Card className="overflow-hidden">
        <div className="bg-brand-gradient h-16" aria-hidden />
        <CardContent className="px-5 pb-5 pt-0">
          <Link href={profileHref} className="group block">
            <Avatar className="-mt-8 h-16 w-16 ring-4 ring-card">
              <AvatarImage
                src={me?.avatarUrl ?? undefined}
                alt={me?.username ?? t("common.you")}
              />
              <AvatarFallback className="text-lg">
                {initials(me?.name ?? null, me?.username ?? "")}
              </AvatarFallback>
            </Avatar>
            <span className="mt-2 block truncate text-base font-bold group-hover:underline">
              {me?.name ?? me?.username ?? t("nav.yourProfile")}
            </span>
            <span className="block truncate text-sm text-muted-foreground">
              {me ? (
                <bdi dir="ltr">@{me.username}</bdi>
              ) : (
                t("nav.viewYourProfile")
              )}
            </span>
          </Link>
          {myPoints !== null && (
            <p className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-amber-500/10 px-3 py-1 text-sm font-semibold text-amber-600 dark:text-amber-400">
              <Trophy className="h-4 w-4" />
              {t("common.points", { count: myPoints })}
            </p>
          )}
          <Button className="mt-4 w-full" onClick={createPost}>
            <PenLine /> {t("nav.createPost")}
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-2.5">
          <nav aria-label={t("nav.quickLinks")}>
            <ul className="space-y-1">
              {NAV_LINKS.map(({ href, labelKey, icon: Icon }) => {
                const active =
                  pathname === href ||
                  (href !== "/home" && pathname.startsWith(`${href}/`));
                const badge = formatBadgeCount(countFor(href, counts));
                return (
                  <li key={href}>
                    <Link
                      href={href}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "flex min-h-11 items-center gap-3 rounded-2xl px-3 py-2 text-[15px] font-medium transition-colors",
                        active
                          ? "bg-primary/10 font-bold text-primary"
                          : "text-foreground/80 hover:bg-accent",
                      )}
                    >
                      <span
                        className={cn(
                          "flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition-colors",
                          active
                            ? "bg-brand-gradient text-white shadow-glow"
                            : "bg-muted text-muted-foreground",
                        )}
                      >
                        <Icon className="h-5 w-5" />
                      </span>
                      <span className="flex-1 truncate">{t(labelKey)}</span>
                      {badge && (
                        <span className="bg-brand-gradient flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[11px] font-bold text-white">
                          {badge}
                        </span>
                      )}
                    </Link>
                  </li>
                );
              })}
              <li>
                <Link
                  href={profileHref}
                  aria-current={
                    me && pathname === profileHref ? "page" : undefined
                  }
                  className={cn(
                    "flex min-h-11 items-center gap-3 rounded-2xl px-3 py-2 text-[15px] font-medium transition-colors",
                    me && pathname === profileHref
                      ? "bg-primary/10 font-bold text-primary"
                      : "text-foreground/80 hover:bg-accent",
                  )}
                >
                  <span
                    className={cn(
                      "flex h-9 w-9 shrink-0 items-center justify-center rounded-xl",
                      me && pathname === profileHref
                        ? "bg-brand-gradient text-white shadow-glow"
                        : "bg-muted text-muted-foreground",
                    )}
                  >
                    <User className="h-5 w-5" />
                  </span>
                  <span className="flex-1 truncate">{t("common.profile")}</span>
                </Link>
              </li>
            </ul>
          </nav>
        </CardContent>
      </Card>
    </div>
  );
}

/**
 * Desktop right sidebar (≥1280px): social widgets fed only by existing
 * endpoints — Games leaderboard top 5 (/api/games/leaderboard) and
 * people-you-may-know (/api/friends/suggestions). Widgets with no data
 * simply do not render; nothing is invented.
 */
export function RightSidebar() {
  const { t } = useLocale();
  const [leaders, setLeaders] = useState<Leader[] | null>(null);
  const [suggestions, setSuggestions] = useState<Suggestion[] | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/games/leaderboard")
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { leaders?: Leader[] } | null) => {
        if (!cancelled) setLeaders(data?.leaders?.slice(0, 5) ?? []);
      })
      .catch(() => {
        if (!cancelled) setLeaders([]);
      });
    fetch("/api/friends/suggestions?limit=5")
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { suggestions?: Suggestion[] } | null) => {
        if (!cancelled) setSuggestions(data?.suggestions ?? []);
      })
      .catch(() => {
        if (!cancelled) setSuggestions([]);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="space-y-4">
      <Card className="overflow-hidden">
        <div className="bg-brand-gradient p-5 text-white">
          <p className="flex items-center gap-2 text-base font-bold">
            <Gamepad2 className="h-5 w-5" /> {t("common.games")}
          </p>
          <p className="mt-1 text-sm text-white/85">{t("games.subtitle")}</p>
          <Button
            asChild
            variant="secondary"
            size="sm"
            className="mt-3 bg-white font-bold text-primary hover:bg-white/90"
          >
            <Link href="/games">{t("common.games")}</Link>
          </Button>
        </div>
      </Card>

      {(leaders === null || leaders.length > 0) && (
        <Card>
          <CardContent className="p-5">
            <h2 className="flex items-center gap-2 text-base font-bold">
              <Trophy className="h-5 w-5 text-amber-500" />
              {t("games.leaderboard")}
            </h2>
            {leaders === null ? (
              <div className="mt-3 space-y-2">
                {[0, 1, 2].map((i) => (
                  <Skeleton key={i} className="h-10 w-full" />
                ))}
              </div>
            ) : (
              <ol className="mt-2 divide-y divide-border/60">
                {leaders.map((entry) => (
                  <li key={entry.userId}>
                    <Link
                      href={`/profile/${entry.username}`}
                      className="flex items-center gap-3 rounded-xl px-1 py-2 transition-colors hover:bg-accent/60"
                    >
                      <span className="w-7 shrink-0 text-center text-sm font-bold">
                        {entry.rank === 1
                          ? "🥇"
                          : entry.rank === 2
                            ? "🥈"
                            : entry.rank === 3
                              ? "🥉"
                              : `#${entry.rank}`}
                      </span>
                      <Avatar className="h-9 w-9 shrink-0">
                        <AvatarImage
                          src={entry.avatarUrl ?? undefined}
                          alt={entry.username}
                        />
                        <AvatarFallback>
                          {initials(entry.name, entry.username)}
                        </AvatarFallback>
                      </Avatar>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold">
                          {entry.name ?? entry.username}
                        </span>
                        <span className="block truncate text-xs text-muted-foreground">
                          <bdi dir="ltr">@{entry.username}</bdi>
                        </span>
                      </span>
                      <span className="shrink-0 rounded-full bg-amber-500/10 px-2 py-0.5 text-xs font-bold text-amber-600 dark:text-amber-400">
                        {t("common.points", { count: entry.points })}
                      </span>
                    </Link>
                  </li>
                ))}
              </ol>
            )}
            <Link
              href="/games"
              className="mt-2 inline-block text-sm font-semibold text-primary hover:underline"
            >
              {t("common.seeAll")}
            </Link>
          </CardContent>
        </Card>
      )}

      {(suggestions === null || suggestions.length > 0) && (
        <Card>
          <CardContent className="p-5">
            <h2 className="flex items-center gap-2 text-base font-bold">
              <Users className="h-5 w-5 text-primary" />
              {t("friends.suggestions")}
            </h2>
            {suggestions === null ? (
              <div className="mt-3 space-y-2">
                {[0, 1, 2].map((i) => (
                  <Skeleton key={i} className="h-10 w-full" />
                ))}
              </div>
            ) : (
              <ul className="mt-2 divide-y divide-border/60">
                {suggestions.map((person) => (
                  <li key={person.id}>
                    <Link
                      href={`/profile/${person.username}`}
                      className="flex items-center gap-3 rounded-xl px-1 py-2 transition-colors hover:bg-accent/60"
                    >
                      <Avatar className="h-9 w-9 shrink-0">
                        <AvatarImage
                          src={person.avatarUrl ?? undefined}
                          alt={person.username}
                        />
                        <AvatarFallback>
                          {initials(person.name, person.username)}
                        </AvatarFallback>
                      </Avatar>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold">
                          {person.name ?? person.username}
                        </span>
                        <span className="block truncate text-xs text-muted-foreground">
                          <bdi dir="ltr">@{person.username}</bdi>
                        </span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
            <Link
              href="/friends"
              className="mt-2 inline-block text-sm font-semibold text-primary hover:underline"
            >
              {t("common.seeAll")}
            </Link>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
