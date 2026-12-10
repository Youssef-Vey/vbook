import Link from "next/link";
import { Bell, Home, MessageCircle, Search, User, Users, UsersRound } from "lucide-react";
import { auth } from "@/lib/auth";
import { cn } from "@/lib/utils";

/**
 * Mobile bottom navigation for the authenticated area.
 * Server component: reads the session so the profile link points at the
 * signed-in user's own profile. Desktop shows the same links inline in
 * the (app) header; on mobile this bar is fixed to the bottom.
 */
export async function BottomNav({ currentPath }: { currentPath?: string }) {
  const session = await auth();
  const username = session?.user?.username;
  const links = [
    { href: "/home", label: "Home", icon: Home },
    { href: "/search", label: "Search", icon: Search },
    { href: "/friends", label: "Friends", icon: Users },
    { href: "/groups", label: "Groups", icon: UsersRound },
    { href: "/messages", label: "Messages", icon: MessageCircle },
    { href: "/notifications", label: "Alerts", icon: Bell },
    {
      href: username ? `/profile/${username}` : "/login",
      label: "Profile",
      icon: User,
    },
  ];
  return (
    <nav
      aria-label="Main navigation"
      className="fixed inset-x-0 bottom-0 z-40 border-t bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60 md:hidden"
    >
      <ul className="flex items-stretch justify-around">
        {links.map(({ href, label, icon: Icon }) => {
          const active = currentPath === href;
          return (
            <li key={href} className="flex-1">
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex flex-col items-center gap-1 py-2 text-[11px]",
                  active ? "font-semibold text-primary" : "text-muted-foreground",
                )}
              >
                <Icon className="h-5 w-5" />
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
