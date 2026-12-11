import { auth } from "@/lib/auth";
import { getTranslator } from "@/lib/i18n/server";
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
  const { t } = await getTranslator();
  const username = session?.user?.username;
  const links: BottomNavLinkDef[] = [
    { href: "/home", label: t("common.home"), icon: "home" },
    { href: "/search", label: t("common.search"), icon: "search" },
    { href: "/friends", label: t("common.friends"), icon: "friends" },
    { href: "/groups", label: t("common.groups"), icon: "groups" },
    { href: "/messages", label: t("common.messages"), icon: "messages" },
    // Games takes the Alerts slot on mobile (7 items max at 390px); the
    // header bell already covers notifications with its badge.
    { href: "/games", label: t("common.games"), icon: "games" },
    {
      href: username ? `/profile/${username}` : "/login",
      label: t("common.profile"),
      icon: "profile",
    },
  ];
  return (
    <nav
      aria-label={t("nav.mainNavigation")}
      className="fixed inset-x-0 bottom-0 z-40 border-t bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60 md:hidden"
    >
      <BottomNavLinks links={links} currentPath={currentPath} />
    </nav>
  );
}
