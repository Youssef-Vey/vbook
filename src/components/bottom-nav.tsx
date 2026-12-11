import { auth } from "@/lib/auth";
import {
  BottomNavLinks,
  type BottomNavLinkDef,
} from "@/components/bottom-nav-links";

/**
 * Mobile bottom navigation for the authenticated area.
 * Server component: reads the session so the profile link points at the
 * signed-in user's own profile. Desktop shows the same links inline in
 * the (app) header; on mobile this bar is fixed to the bottom.
 * The links themselves render in BottomNavLinks (client) so the
 * Friends / Messages / Notifications icons can show live badges from
 * /api/nav-counts, matching the desktop AppNav.
 */
export async function BottomNav({ currentPath }: { currentPath?: string }) {
  const session = await auth();
  const username = session?.user?.username;
  const links: BottomNavLinkDef[] = [
    { href: "/home", label: "Home", icon: "home" },
    { href: "/search", label: "Search", icon: "search" },
    { href: "/friends", label: "Friends", icon: "friends" },
    { href: "/groups", label: "Groups", icon: "groups" },
    { href: "/messages", label: "Messages", icon: "messages" },
    // Games takes the Alerts slot on mobile (7 items max at 390px); the
    // header bell already covers notifications with its badge.
    { href: "/games", label: "Games", icon: "games" },
    {
      href: username ? `/profile/${username}` : "/login",
      label: "Profile",
      icon: "profile",
    },
  ];
  return (
    <nav
      aria-label="Main navigation"
      className="fixed inset-x-0 bottom-0 z-40 border-t bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60 md:hidden"
    >
      <BottomNavLinks links={links} currentPath={currentPath} />
    </nav>
  );
}
