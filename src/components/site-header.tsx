import Link from "next/link";
import { Button } from "@/components/ui/button";

/**
 * Minimal site header placeholder (Phase 1).
 * The auth phase adds session-aware nav (avatar menu, notifications);
 * the feed phase adds search. Keep this file as the single header.
 */
export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 w-full border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
      <div className="container flex h-14 items-center justify-between">
        <Link href="/" className="text-lg font-bold tracking-tight">
          VBook
        </Link>
        <nav className="flex items-center gap-2">
          <Button asChild variant="ghost">
            <Link href="/login">Log in</Link>
          </Button>
          <Button asChild>
            <Link href="/register">Sign up</Link>
          </Button>
        </nav>
      </div>
    </header>
  );
}
