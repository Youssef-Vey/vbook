"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Bell,
  Gamepad2,
  Home,
  MessageCircle,
  Search,
  Store,
  User,
  Users,
  UsersRound,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useNavCounts, type NavCounts } from "@/hooks/use-nav-counts";
import { NavBadge } from "@/components/nav-badge";

const ICONS = {
  home: Home,
  search: Search,
  friends: Users,
  groups: UsersRound,
  messages: MessageCircle,
  games: Gamepad2,
  marketplace: Store,
  notifications: Bell,
  profile: User,
} as const;

export type BottomNavLinkDef = {
  href: string;
  label: string;
  icon: keyof typeof ICONS;
};

/** Badge count for a bottom-nav link (0 = no badge). Home, Groups, Search and Profile have none. */
function countFor(href: string, counts: NavCounts): number {
  if (href === "/friends") return counts.pendingFriendRequests;
  if (href === "/messages") return counts.unreadMessages;
  if (href === "/notifications") return counts.unreadNotifications;
  return 0;
}

/**
 * Client-rendered links for the mobile bottom nav: same links as the
 * desktop AppNav, with the same badges from /api/nav-counts (shared
 * poller, 30s cadence, refetch on page change). The active link is
 * derived from the real pathname — the server wrapper cannot read it.
 */
export function BottomNavLinks({
  links,
  currentPath,
}: {
  links: BottomNavLinkDef[];
  currentPath?: string;
}) {
  const pathname = usePathname() ?? "";
  const counts = useNavCounts();
  const current = currentPath ?? pathname;
  return (
    <ul className="flex items-stretch justify-around px-1.5 py-1.5">
      {links.map(({ href, label, icon }) => {
        const Icon = ICONS[icon];
        const active =
          current === href ||
          (href !== "/home" && current.startsWith(`${href}/`));
        return (
          <li key={href} className="flex-1">
            <Link
              href={href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex min-h-[52px] min-w-0 flex-col items-center justify-center gap-0.5 whitespace-nowrap rounded-3xl px-1 py-1.5 text-[10px] transition-all duration-200 active:scale-95",
                active
                  ? "font-bold text-primary"
                  : "font-medium text-muted-foreground",
              )}
            >
              <span
                className={cn(
                  "relative flex h-8 w-11 items-center justify-center rounded-full transition-all duration-200",
                  active && "bg-brand-gradient text-white shadow-glow",
                )}
              >
                <Icon className="h-5 w-5" />
                <NavBadge count={countFor(href, counts)} />
              </span>
              <span className="max-w-full truncate">{label}</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
