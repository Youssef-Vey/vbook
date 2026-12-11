import Link from "next/link";
import { LanguagePicker } from "@/components/language-picker";
import { NotificationBell } from "@/components/notification-bell";
import { PresenceHeartbeat } from "@/components/presence-heartbeat";
import { BottomNav } from "@/components/bottom-nav";
import { AppNav } from "@/components/app-nav";
import { HeaderSearch } from "@/components/header-search";
import { UserMenu } from "@/components/user-menu";
import { Logo } from "@/components/logo";
import { getTranslator } from "@/lib/i18n/server";

/**
 * Facebook-style app header.
 *
 * Left: VeeBook logo + search box. Center: icon nav (Home / Friends /
 * Groups / Messages / Notifications) with a blue active state.
 * Right: notification bell + session-aware avatar menu (profile,
 * settings, dark/light mode, log out). The public landing page keeps
 * its own SiteHeader (login/signup) — this header is for the signed-in
 * area only. Mobile keeps BottomNav for the same links.
 */
export default async function AppLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const { t } = await getTranslator();
  return (
    <div className="min-h-screen bg-background">
      <PresenceHeartbeat />
      <header className="sticky top-0 z-40 w-full border-b bg-card shadow-sm">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-2 px-3 sm:px-4">
          <div className="flex min-w-0 items-center gap-2">
            <Link href="/home" className="flex shrink-0 items-center" aria-label={t("common.veebookHome")}>
              <Logo size="md" wordmarkClassName="hidden lg:inline" />
            </Link>
            <HeaderSearch />
          </div>
          <AppNav />
          <div className="flex shrink-0 items-center gap-1 sm:gap-2">
            <LanguagePicker />
            <NotificationBell />
            <UserMenu />
          </div>
        </div>
      </header>
      <main className="container px-4 py-4 pb-24 md:pb-6">{children}</main>
      <BottomNav />
    </div>
  );
}
