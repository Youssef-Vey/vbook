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
    { href: "/friends", label: t("common.friends"), icon: "friends" },
    { href: "/groups", label: t("common.groups"), icon: "groups" },
    { href: "/messages", label: t("common.messages"), icon: "messages" },
    // Games takes the Alerts slot on mobile (7 items max at 390px); the
    // header bell already covers notifications with its badge.
    { href: "/games", label: t("common.games"), icon: "games" },
    // Marketplace takes the Search slot on mobile: 8 items would give
    // each ~44px at 390px, too tight for the 44px icon pill + label.
    // Search stays available via the header search pill. The short
    // label ("Market") fits the slot; "Marketplace" would truncate.
    {
      href: "/marketplace",
      label: t("nav.marketplaceShort"),
      icon: "marketplace",
    },
    {
      href: username ? `/profile/${username}` : "/login",
      label: t("common.profile"),
      icon: "profile",
    },
  ];
  return (
    <nav
      aria-label={t("nav.mainNavigation")}
      className="fixed inset-x-0 bottom-0 z-40 px-3 md:hidden"
      style={{
        paddingBottom: "calc(env(safe-area-inset-bottom, 0px) + 0.75rem)",
      }}
    >
      <div className="glass mx-auto max-w-md rounded-[1.75rem] border border-border/60 shadow-lift">
        <BottomNavLinks links={links} currentPath={currentPath} />
      </div>
    </nav>
  );
}
