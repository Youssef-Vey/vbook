import Link from "next/link";
import {
  MessageCircle,
  Newspaper,
  ShieldCheck,
  Users,
  UsersRound,
} from "lucide-react";
import { SiteHeader } from "@/components/site-header";
import { Button } from "@/components/ui/button";
import { Logo } from "@/components/logo";

/**
 * Landing page for VeeBook.
 * Modern animated hero with gradient blobs, feature cards and a
 * 3-step "how it works" — links to /login and /register.
 */

const FEATURES = [
  {
    icon: Newspaper,
    title: "Feed",
    description: "Share posts, photos and updates with your whole school.",
  },
  {
    icon: Users,
    title: "Friends",
    description: "Add classmates, follow their posts and grow your circle.",
  },
  {
    icon: UsersRound,
    title: "Groups",
    description: "Join groups for your branch, your class or your hobbies.",
  },
  {
    icon: MessageCircle,
    title: "Messaging",
    description: "Chat one-to-one with friends, right inside VeeBook.",
  },
  {
    icon: ShieldCheck,
    title: "Admin approval",
    description: "Every account is approved by an admin — no strangers.",
  },
];

const STEPS = [
  {
    n: "1",
    title: "Register",
    description: "Sign up with your email and your branch.",
  },
  {
    n: "2",
    title: "Admin approves",
    description: "An admin reviews your account and approves it.",
  },
  {
    n: "3",
    title: "Connect",
    description: "Post, join groups and message your classmates.",
  },
];

export default function Home() {
  return (
    <div className="relative flex min-h-screen flex-col overflow-hidden">
      <SiteHeader />
      <main className="relative flex-1">
        {/* Gradient hero background + floating blobs */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(60%_50%_at_50%_0%,hsl(var(--primary)/0.12),transparent_70%)] dark:bg-[radial-gradient(60%_50%_at_50%_0%,hsl(var(--primary)/0.18),transparent_70%)]"
        />
        <div
          aria-hidden="true"
          className="animate-blob pointer-events-none absolute -left-24 top-24 -z-10 h-72 w-72 rounded-full bg-blue-400/25 blur-3xl dark:bg-blue-500/20"
        />
        <div
          aria-hidden="true"
          className="animate-blob pointer-events-none absolute -right-24 top-64 -z-10 h-72 w-72 rounded-full bg-violet-400/25 blur-3xl dark:bg-violet-500/20"
          style={{ animationDelay: "-7s" }}
        />

        {/* Hero */}
        <section className="mx-auto flex max-w-3xl flex-col items-center px-4 pb-16 pt-14 text-center sm:pt-20">
          <div className="animate-fade-up">
            <Logo size="lg" showWordmark={false} className="animate-float-slow" />
          </div>
          <h1
            className="animate-fade-up mt-6 text-4xl font-bold tracking-tight sm:text-6xl"
            style={{ animationDelay: "0.08s" }}
          >
            <span className="bg-gradient-to-r from-blue-600 via-blue-500 to-violet-600 bg-clip-text text-transparent dark:from-blue-400 dark:via-blue-300 dark:to-violet-400">
              VeeBook
            </span>{" "}
            — the social network for your school
          </h1>
          <p
            className="animate-fade-up mt-4 max-w-xl text-lg text-muted-foreground"
            style={{ animationDelay: "0.16s" }}
          >
            Connect with classmates, share posts, join groups, and message
            friends — all in one place built for schools.
          </p>
          <div
            className="animate-fade-up mt-8 flex flex-col gap-3 sm:flex-row"
            style={{ animationDelay: "0.24s" }}
          >
            <Button asChild size="lg">
              <Link href="/register">Get started</Link>
            </Button>
            <Button asChild size="lg" variant="outline">
              <Link href="/login">Log in</Link>
            </Button>
          </div>
          <p
            className="animate-fade-up mt-6 text-sm text-muted-foreground"
            style={{ animationDelay: "0.32s" }}
          >
            Free for your whole school — register with your email and the
            admin approves your account.
          </p>
        </section>

        {/* Features */}
        <section className="mx-auto max-w-5xl px-4 pb-16">
          <h2 className="animate-fade-up text-center text-2xl font-bold tracking-tight sm:text-3xl">
            Everything your school needs
          </h2>
          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((feature, i) => (
              <article
                key={feature.title}
                className="animate-fade-up rounded-xl border bg-card p-5 shadow-sm transition-transform duration-300 hover:-translate-y-1 hover:shadow-md"
                style={{ animationDelay: `${0.1 + i * 0.07}s` }}
              >
                <span className="flex h-11 w-11 items-center justify-center rounded-lg bg-gradient-to-br from-blue-600 to-violet-600 text-white">
                  <feature.icon className="h-5 w-5" />
                </span>
                <h3 className="mt-4 text-lg font-semibold">{feature.title}</h3>
                <p className="mt-1 text-sm text-muted-foreground">
                  {feature.description}
                </p>
              </article>
            ))}
          </div>
        </section>

        {/* How it works */}
        <section className="mx-auto max-w-5xl px-4 pb-20">
          <h2 className="animate-fade-up text-center text-2xl font-bold tracking-tight sm:text-3xl">
            How it works
          </h2>
          <div className="mt-8 grid gap-4 sm:grid-cols-3">
            {STEPS.map((step, i) => (
              <article
                key={step.n}
                className="animate-fade-up rounded-xl border bg-card p-5 text-center shadow-sm"
                style={{ animationDelay: `${0.1 + i * 0.1}s` }}
              >
                <span className="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-primary text-lg font-bold text-primary-foreground">
                  {step.n}
                </span>
                <h3 className="mt-4 text-lg font-semibold">{step.title}</h3>
                <p className="mt-1 text-sm text-muted-foreground">
                  {step.description}
                </p>
              </article>
            ))}
          </div>
        </section>
      </main>
      <footer className="border-t py-6 text-center text-sm text-muted-foreground">
        VeeBook — the social network for your school
      </footer>
    </div>
  );
}
