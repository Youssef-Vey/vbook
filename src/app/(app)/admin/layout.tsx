import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import Link from "next/link";
import {
  AdminForbiddenError,
  getAdminSessionWithScopes,
} from "@/lib/admin";
import type { AdminScope } from "@/lib/admin-scopes";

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

  const links: Array<{ href: string; label: string; scope?: AdminScope }> = [
    { href: "/admin", label: "Dashboard" },
    { href: "/admin/users", label: "Users", scope: "users.view" },
    { href: "/admin/reports", label: "Reports", scope: "reports.manage" },
    { href: "/admin/audit", label: "Audit log", scope: "audit.view" },
    { href: "/admin/settings", label: "Settings", scope: "settings.manage" },
  ];
  const visibleLinks = links.filter(
    (l) => !l.scope || scopes.includes(l.scope),
  );

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:py-8">
      <header className="mb-6">
        <h1 className="text-2xl font-bold tracking-tight">Admin</h1>
        <p className="text-sm text-muted-foreground">
          Manage users, review reports and inspect the audit log.
        </p>
        {visibleLinks.length === 1 ? (
          <p className="mt-3 rounded-md border px-3 py-2 text-sm text-muted-foreground">
            You are an admin, but the owner hasn&apos;t granted you any
            permissions yet — ask the owner to give you access to a section.
          </p>
        ) : null}
        <nav className="mt-4 flex flex-wrap gap-2" aria-label="Admin sections">
          {visibleLinks.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              className="rounded-md border bg-background px-3 py-1.5 text-sm font-medium hover:bg-accent hover:text-accent-foreground"
            >
              {l.label}
            </Link>
          ))}
        </nav>
      </header>
      {children}
    </div>
  );
}
