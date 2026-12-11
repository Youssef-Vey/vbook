import Link from "next/link";
import { Button } from "@/components/ui/button";
import { LanguagePicker } from "@/components/language-picker";
import { Logo } from "@/components/logo";
import { getTranslator } from "@/lib/i18n/server";

/**
 * Public site header for the landing page (logged out): logo, language
 * picker, log in / sign up.
 */
export async function SiteHeader() {
  const { t } = await getTranslator();
  return (
    <header className="sticky top-0 z-40 w-full border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
      <div className="container flex h-14 items-center justify-between">
        <Link href="/" aria-label={t("common.veebookHome")}>
          <Logo size="sm" />
        </Link>
        <nav className="flex items-center gap-1 sm:gap-2">
          <LanguagePicker />
          <Button asChild variant="ghost">
            <Link href="/login">{t("common.logIn")}</Link>
          </Button>
          <Button asChild>
            <Link href="/register">{t("common.signUp")}</Link>
          </Button>
        </nav>
      </div>
    </header>
  );
}
