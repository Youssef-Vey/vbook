import Link from "next/link";
import { LanguagePicker } from "@/components/language-picker";
import { NotificationBell } from "@/components/notification-bell";
import { PresenceHeartbeat } from "@/components/presence-heartbeat";
import { BottomNav } from "@/components/bottom-nav";
import { AppNav } from "@/components/app-nav";
import { HeaderSearch } from "@/components/header-search";
import { UserMenu } from "@/components/user-menu";
import { Logo } from "@/components/logo";
import { LeftSidebar, RightSidebar } from "@/components/desktop-sidebars";
import { getTranslator } from "@/lib/i18n/server";

/**
 * VeeBook app shell.
 *
 * Glass sticky header: logo + search, center icon nav (tablet widths),
 * language picker, notification bell, avatar menu. Mobile gets the
 * floating bottom navigation. Desktop (≥1024px) gets a left sidebar
 * (profile + navigation + create post) and, from ≥1280px, a right
 * sidebar with leaderboard / suggestions widgets; the page content
 * sits in the central column. The public landing page keeps its own
 * SiteHeader — this shell is for the signed-in area only.
 */
export default async function AppLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const { t } = await getTranslator();
  return (
    <div className="min-h-screen">
      <PresenceHeartbeat />
      <header className="glass sticky top-0 z-40 w-full border-b border-border/60">
        <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-2 px-3 sm:px-4 lg:px-6">
          <div className="flex min-w-0 items-center gap-2 sm:gap-3">
            <Link
              href="/home"
              className="flex shrink-0 items-center rounded-full transition-transform hover:scale-[1.03] active:scale-95"
              aria-label={t("common.veebookHome")}
            >
              <Logo size="md" wordmarkClassName="hidden sm:inline" />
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
        <div className="brand-hairline h-px opacity-70" aria-hidden />
      </header>

      <div className="mx-auto grid w-full max-w-[1440px] grid-cols-1 gap-6 px-3 py-4 sm:px-4 sm:py-6 lg:grid-cols-[280px_minmax(0,1fr)] lg:px-6 xl:grid-cols-[280px_minmax(0,1fr)_320px]">
        <aside className="sticky top-24 hidden max-h-[calc(100vh-7rem)] self-start overflow-y-auto pb-2 lg:block [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <LeftSidebar />
        </aside>
        <main className="min-w-0 pb-28 md:pb-8">{children}</main>
        <aside className="sticky top-24 hidden max-h-[calc(100vh-7rem)] self-start overflow-y-auto pb-2 xl:block [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <RightSidebar />
        </aside>
      </div>

      <BottomNav />
    </div>
  );
}
