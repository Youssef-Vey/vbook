import Link from "next/link";
import { SiteHeader } from "@/components/site-header";
import { Button } from "@/components/ui/button";

/**
 * Landing page placeholder (Phase 1).
 * Real marketing copy, feed, and feature sections belong to later phases.
 * This page intentionally only introduces VBook and links to /login and
 * /register (routes to be built by the auth phase).
 */
export default function Home() {
  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />
      <main className="flex flex-1 flex-col items-center justify-center px-4 py-16 text-center">
        <h1 className="max-w-2xl text-4xl font-bold tracking-tight sm:text-5xl">
          VBook — the social network for your school
        </h1>
        <p className="mt-4 max-w-xl text-lg text-muted-foreground">
          Connect with classmates, share posts, join groups, and message
          friends — all in one place built for schools.
        </p>
        <div className="mt-8 flex flex-col gap-3 sm:flex-row">
          <Button asChild size="lg">
            <Link href="/register">Get started</Link>
          </Button>
          <Button asChild size="lg" variant="outline">
            <Link href="/login">Log in</Link>
          </Button>
        </div>
        <p className="mt-6 text-sm text-muted-foreground">
          Phase 1: foundation only — feed, friends, messaging, and admin
          arrive in later phases.
        </p>
      </main>
      <footer className="border-t py-6 text-center text-sm text-muted-foreground">
        VBook — Phase 1 scaffold
      </footer>
    </div>
  );
}
