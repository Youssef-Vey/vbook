import Link from "next/link";
import { BookOpenText } from "lucide-react";
import { NotificationBell } from "@/components/notification-bell";
import { BottomNav } from "@/components/bottom-nav";
import { AppNav } from "@/components/app-nav";
import { HeaderSearch } from "@/components/header-search";
import { UserMenu } from "@/components/user-menu";

/**
 * Facebook-style app header.
 *
 * Left: VBook logo + search box. Center: icon nav (Home / Friends /
 * Groups / Messages / Notifications) with a blue active state.
 * Right: notification bell + session-aware avatar menu (profile,
 * settings, dark/light mode, log out). The public landing page keeps
 * its own SiteHeader (login/signup) — this header is for the signed-in
 * area only. Mobile keeps BottomNav for the same links.
 */
export default function AppLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-40 w-full border-b bg-card shadow-sm">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-2 px-3 sm:px-4">
          <div className="flex min-w-0 items-center gap-2">
            <Link href="/home" className="flex shrink-0 items-center gap-2" aria-label="VBook home">
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-primary text-primary-foreground">
                <BookOpenText className="h-5 w-5" />
              </span>
              <span className="hidden text-xl font-extrabold tracking-tight text-primary lg:inline">
                VBook
              </span>
            </Link>
            <HeaderSearch />
          </div>
          <AppNav />
          <div className="flex shrink-0 items-center gap-1 sm:gap-2">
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
