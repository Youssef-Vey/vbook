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
import { getTranslator } from "@/lib/i18n/server";

/**
 * Landing page for VeeBook.
 * Modern animated hero with gradient blobs, feature cards and a
 * 3-step "how it works" — links to /login and /register.
 */

export default async function Home() {
  const { t } = await getTranslator();

  const FEATURES = [
    {
      icon: Newspaper,
      title: t("landing.featureFeedTitle"),
      description: t("landing.featureFeedDesc"),
    },
    {
      icon: Users,
      title: t("common.friends"),
      description: t("landing.featureFriendsDesc"),
    },
    {
      icon: UsersRound,
      title: t("common.groups"),
      description: t("landing.featureGroupsDesc"),
    },
    {
      icon: MessageCircle,
      title: t("landing.featureMessagingTitle"),
      description: t("landing.featureMessagingDesc"),
    },
    {
      icon: ShieldCheck,
      title: t("landing.featureAdminTitle"),
      description: t("landing.featureAdminDesc"),
    },
  ];

  const STEPS = [
    { n: "1", title: t("landing.step1Title"), description: t("landing.step1Desc") },
    { n: "2", title: t("landing.step2Title"), description: t("landing.step2Desc") },
    { n: "3", title: t("landing.step3Title"), description: t("landing.step3Desc") },
  ];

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
          className="animate-blob pointer-events-none absolute -start-24 top-24 -z-10 h-72 w-72 rounded-full bg-blue-400/25 blur-3xl dark:bg-blue-500/20"
        />
        <div
          aria-hidden="true"
          className="animate-blob pointer-events-none absolute -end-24 top-64 -z-10 h-72 w-72 rounded-full bg-violet-400/25 blur-3xl dark:bg-violet-500/20"
          style={{ animationDelay: "-7s" }}
        />

        {/* Hero */}
        <section className="mx-auto flex max-w-3xl flex-col items-center px-4 pb-16 pt-14 text-center sm:pt-20">
          <div className="animate-fade-up">
            <Logo size="lg" showWordmark={false} className="animate-float-slow" />
          </div>
          <h1
            className="animate-fade-up mt-6 text-4xl font-extrabold tracking-tight sm:text-6xl"
            style={{ animationDelay: "0.08s" }}
          >
            <span className="bg-gradient-to-r rtl:bg-gradient-to-l from-blue-600 via-blue-500 to-violet-600 bg-clip-text text-transparent dark:from-blue-400 dark:via-blue-300 dark:to-violet-400">
              VeeBook
            </span>{" "}
            {t("landing.heroTitleSuffix")}
          </h1>
          <p
            className="animate-fade-up mt-4 max-w-xl text-lg text-muted-foreground"
            style={{ animationDelay: "0.16s" }}
          >
            {t("landing.heroSubtitle")}
          </p>
          <div
            className="animate-fade-up mt-8 flex flex-col gap-3 sm:flex-row"
            style={{ animationDelay: "0.24s" }}
          >
            <Button asChild size="lg">
              <Link href="/register">{t("landing.getStarted")}</Link>
            </Button>
            <Button asChild size="lg" variant="outline">
              <Link href="/login">{t("common.logIn")}</Link>
            </Button>
          </div>
          <p
            className="animate-fade-up mt-6 text-sm text-muted-foreground"
            style={{ animationDelay: "0.32s" }}
          >
            {t("landing.heroNote")}
          </p>
        </section>

        {/* Features */}
        <section className="mx-auto max-w-5xl px-4 pb-16">
          <h2 className="animate-fade-up text-center text-2xl font-bold tracking-tight sm:text-3xl">
            {t("landing.featuresTitle")}
          </h2>
          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((feature, i) => (
              <article
                key={feature.title}
                className="animate-fade-up rounded-[1.35rem] border border-border/70 bg-card p-6 shadow-soft transition-all duration-300 hover:-translate-y-1 hover:shadow-lift dark:shadow-none"
                style={{ animationDelay: `${0.1 + i * 0.07}s` }}
              >
                <span className="bg-brand-gradient flex h-12 w-12 items-center justify-center rounded-2xl text-white shadow-glow">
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
            {t("landing.howTitle")}
          </h2>
          <div className="mt-8 grid gap-4 sm:grid-cols-3">
            {STEPS.map((step, i) => (
              <article
                key={step.n}
                className="animate-fade-up rounded-[1.35rem] border border-border/70 bg-card p-6 text-center shadow-soft dark:shadow-none"
                style={{ animationDelay: `${0.1 + i * 0.1}s` }}
              >
                <span className="bg-brand-gradient mx-auto flex h-11 w-11 items-center justify-center rounded-full text-lg font-extrabold text-white shadow-glow">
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
      <footer className="border-t border-border/60 py-8 text-center text-sm text-muted-foreground">
        {t("common.tagline")}
      </footer>
    </div>
  );
}
