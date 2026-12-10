import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import Link from "next/link";
import { AdminForbiddenError, getAdminSession } from "@/lib/admin";

/**
 * Layout for /admin/* — server-side gate: only ADMIN / SUPER_ADMIN reach
 * any admin page. Unauthenticated users go to /login, signed-in non-admins
 * go to /. API routes re-check independently (never trust the layout alone).
 */
export default async function AdminLayout({
  children,
}: {
  children: ReactNode;
}) {
  try {
    await getAdminSession();
  } catch (error) {
    if (error instanceof AdminForbiddenError) {
      redirect(error.reason === "unauthenticated" ? "/login" : "/");
    }
    throw error;
  }

  const links = [
    { href: "/admin", label: "Dashboard" },
    { href: "/admin/users", label: "Users" },
    { href: "/admin/reports", label: "Reports" },
    { href: "/admin/audit", label: "Audit log" },
    { href: "/admin/settings", label: "Settings" },
  ];

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:py-8">
      <header className="mb-6">
        <h1 className="text-2xl font-bold tracking-tight">Admin</h1>
        <p className="text-sm text-muted-foreground">
          Manage users, review reports and inspect the audit log.
        </p>
        <nav className="mt-4 flex flex-wrap gap-2" aria-label="Admin sections">
          {links.map((l) => (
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
