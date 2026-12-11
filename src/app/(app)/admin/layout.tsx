import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import Link from "next/link";
import {
  AdminForbiddenError,
  getAdminSessionWithScopes,
} from "@/lib/admin";
import type { AdminScope } from "@/lib/admin-scopes";
import { getTranslator } from "@/lib/i18n/server";
import type { TranslationKey } from "@/lib/i18n/dictionaries";

/**
 * Layout for /admin/* — server-side gate: only ADMIN / SUPER_ADMIN reach
 * any admin page. Unauthenticated users go to /login, signed-in non-admins
 * go to /. API routes re-check independently (never trust the layout alone).
 *
 * The nav only shows the sections the signed-in admin actually has a
 * scope for (SUPER_ADMIN sees everything). Each admin page additionally
 * server-guards its own scope and redirects to /admin?denied=<section>
 * when the admin opens it directly by URL.
 */
export default async function AdminLayout({
  children,
}: {
  children: ReactNode;
}) {
  const { t } = await getTranslator();
  let scopes: AdminScope[];
  try {
    const session = await getAdminSessionWithScopes();
    scopes = session.scopes;
  } catch (error) {
    if (error instanceof AdminForbiddenError) {
      redirect(error.reason === "unauthenticated" ? "/login" : "/");
    }
    throw error;
  }

  const links: Array<{
    href: string;
    label: TranslationKey;
    scope?: AdminScope;
  }> = [
    { href: "/admin", label: "admin.dashboard" },
    { href: "/admin/users", label: "admin.users", scope: "users.view" },
    { href: "/admin/reports", label: "admin.reports", scope: "reports.manage" },
    { href: "/admin/audit", label: "admin.auditLog", scope: "audit.view" },
    { href: "/admin/settings", label: "common.settings", scope: "settings.manage" },
  ];
  const visibleLinks = links.filter(
    (l) => !l.scope || scopes.includes(l.scope),
  );

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:py-8">
      <header className="mb-6">
        <h1 className="text-2xl font-bold tracking-tight">{t("admin.title")}</h1>
        <p className="text-sm text-muted-foreground">
          {t("admin.subtitle")}
        </p>
        {visibleLinks.length === 1 ? (
          <p className="mt-3 rounded-md border px-3 py-2 text-sm text-muted-foreground">
            {t("admin.noPermissionsNav")}
          </p>
        ) : null}
        <nav className="mt-4 flex flex-wrap gap-2" aria-label={t("admin.sections")}>
          {visibleLinks.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              className="rounded-md border bg-background px-3 py-1.5 text-sm font-medium hover:bg-accent hover:text-accent-foreground"
            >
              {t(l.label)}
            </Link>
          ))}
        </nav>
      </header>
      {children}
    </div>
  );
}
