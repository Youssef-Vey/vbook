import Link from "next/link";
import { LanguagePicker } from "@/components/language-picker";
import { Logo } from "@/components/logo";
import { getTranslator } from "@/lib/i18n/server";

/** Centered layout for the auth pages (login / register / …). */
export default async function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { t } = await getTranslator();
  return (
    <div className="flex min-h-screen flex-col">
      <header className="border-b py-4">
        <div className="container flex items-center justify-between">
          <Link href="/" aria-label={t("common.veebookHome")}>
            <Logo size="sm" />
          </Link>
          <LanguagePicker />
        </div>
      </header>
      <main className="flex flex-1 items-center justify-center px-4 py-10">
        {children}
      </main>
      <footer className="py-6 text-center text-sm text-muted-foreground">
        {t("common.tagline")}
      </footer>
    </div>
  );
}
