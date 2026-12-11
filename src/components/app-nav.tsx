"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bell, Gamepad2, Home, MessageCircle, Store, Users, UsersRound } from "lucide-react";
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
  { href: "/marketplace", labelKey: "common.marketplace", icon: Store },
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
 * Center icon navigation for the app header (tablet widths; desktop
 * uses the left sidebar, mobile the floating bottom nav). Pill bar with
 * a brand-gradient active state. Each icon shows its own badge (friend
 * requests, unread messages, unread notifications), refreshed on mount,
 * every 30s and on every page change.
 */
export function AppNav() {
  const { t } = useLocale();
  const pathname = usePathname() ?? "";
  const counts = useNavCounts();
  return (
    <nav aria-label={t("nav.mainNavigation")} className="hidden items-center gap-1 rounded-full bg-muted/70 p-1.5 md:flex lg:hidden">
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
              "relative flex h-11 w-12 items-center justify-center rounded-full transition-all duration-200 active:scale-95",
              active
                ? "bg-brand-gradient text-white shadow-glow"
                : "text-muted-foreground hover:bg-card hover:text-foreground",
            )}
          >
            <span className="relative">
              <Icon className="h-6 w-6" />
              <NavBadge count={countFor(href, counts)} />
            </span>
          </Link>
        );
      })}
    </nav>
  );
}
