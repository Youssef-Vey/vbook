import Link from "next/link";
import { NotificationBell } from "@/components/notification-bell";
import { BottomNav } from "@/components/bottom-nav";

/**
 * Minimal authenticated-area layout.
 *
 * NOTE (parallel work): other agents (feed/friends/groups) are building
 * pages under src/app/(app)/ at the same time and may also need this
 * layout — if they replace it, keep the <NotificationBell /> in the
 * header so the unread badge stays visible app-wide.
 */
export default function AppLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-40 w-full border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
        <div className="container flex h-14 items-center justify-between">
          <Link href="/home" className="text-lg font-bold tracking-tight">
            VBook
          </Link>
          <nav className="flex items-center gap-1 text-sm">
            <Link
              href="/home"
              className="rounded-md px-3 py-2 hover:bg-accent"
            >
              Home
            </Link>
            <Link
              href="/friends"
              className="rounded-md px-3 py-2 hover:bg-accent"
            >
              Friends
            </Link>
            <Link
              href="/groups"
              className="rounded-md px-3 py-2 hover:bg-accent"
            >
              Groups
            </Link>
            <Link
              href="/search"
              className="rounded-md px-3 py-2 hover:bg-accent"
            >
              Search
            </Link>
            <Link
              href="/messages"
              className="rounded-md px-3 py-2 hover:bg-accent"
            >
              Messages
            </Link>
            <Link
              href="/notifications"
              className="rounded-md px-3 py-2 hover:bg-accent"
            >
              Notifications
            </Link>
            <NotificationBell />
          </nav>
        </div>
      </header>
      <main className="container px-4 py-4 pb-24 md:pb-4">{children}</main>
      <BottomNav />
    </div>
  );
}
