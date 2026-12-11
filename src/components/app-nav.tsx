"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bell, Gamepad2, Home, MessageCircle, Users, UsersRound } from "lucide-react";
import { cn } from "@/lib/utils";

import { useNavCounts, type NavCounts } from "@/hooks/use-nav-counts";
import { NavBadge } from "@/components/nav-badge";
import { useLocale } from "@/components/locale-provider";

const LINKS = [
  { href: "/home", labelKey: "common.home", icon: Home },
  { href: "/friends", labelKey: "common.friends", icon: Users },
  { href: "/groups", labelKey: "common.groups", icon: UsersRound },
  { href: "/messages", labelKey: "common.messages", icon: MessageCircle },
  { href: "/games", labelKey: "common.games", icon: Gamepad2 },
  { href: "/notifications", labelKey: "common.notifications", icon: Bell },
] as const;

/** Badge count for a nav link (0 = no badge). Home and Groups have none. */
function countFor(href: string, counts: NavCounts): number {
  if (href === "/friends") return counts.pendingFriendRequests;
  if (href === "/messages") return counts.unreadMessages;
  if (href === "/notifications") return counts.unreadNotifications;
  return 0;
}

/**
 * Facebook-style center icon navigation for the app header.
 * The active section gets the blue icon + blue underline bar.
 * Each icon shows its own badge (friend requests, unread messages,
 * unread notifications), refreshed on mount, every 30s and on every
 * page change. Hidden on mobile — BottomNav covers the same links there.
 */
export function AppNav() {
  const { t } = useLocale();
  const pathname = usePathname() ?? "";
  const counts = useNavCounts();
  return (
    <nav aria-label={t("nav.mainNavigation")} className="hidden h-14 items-stretch md:flex">
      {LINKS.map(({ href, labelKey, icon: Icon }) => {
        const label = t(labelKey);
        const active =
          pathname === href || (href !== "/home" && pathname.startsWith(href));
        return (
          <Link
            key={href}
            href={href}
            aria-label={label}
            aria-current={active ? "page" : undefined}
            title={label}
            className={cn(
              "relative flex w-20 items-center justify-center rounded-lg transition-colors lg:w-28",
              active ? "text-primary" : "text-muted-foreground hover:bg-accent",
            )}
          >
            <span className="relative">
              <Icon className="h-6 w-6" />
              <NavBadge count={countFor(href, counts)} />
            </span>
            {active && (
              <span className="absolute inset-x-2 bottom-0 h-[3px] rounded-t-full bg-primary" />
            )}
          </Link>
        );
      })}
    </nav>
  );
}
