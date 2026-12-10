"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bell, Home, MessageCircle, Users, UsersRound } from "lucide-react";
import { cn } from "@/lib/utils";

const LINKS = [
  { href: "/home", label: "Home", icon: Home },
  { href: "/friends", label: "Friends", icon: Users },
  { href: "/groups", label: "Groups", icon: UsersRound },
  { href: "/messages", label: "Messages", icon: MessageCircle },
  { href: "/notifications", label: "Notifications", icon: Bell },
] as const;

/**
 * Facebook-style center icon navigation for the app header.
 * The active section gets the blue icon + blue underline bar.
 * Hidden on mobile — BottomNav covers the same links there.
 */
export function AppNav() {
  const pathname = usePathname() ?? "";
  return (
    <nav aria-label="Main navigation" className="hidden h-14 items-stretch md:flex">
      {LINKS.map(({ href, label, icon: Icon }) => {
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
            <Icon className="h-6 w-6" />
            {active && (
              <span className="absolute inset-x-2 bottom-0 h-[3px] rounded-t-full bg-primary" />
            )}
          </Link>
        );
      })}
    </nav>
  );
}
