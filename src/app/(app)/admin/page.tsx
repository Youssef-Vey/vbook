"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { api, ErrorBox, Loading } from "@/app/(app)/admin/_components/shared";
import type { AdminStats } from "@/lib/admin";
import type { AdminScope } from "@/lib/admin-scopes";

/**
 * Admin dashboard — real counts from GET /api/admin/stats.
 * Charts are plain proportional bars over real counts (no chart library, no
 * invented data). Nothing here is hardcoded: every number comes from the API.
 *
 * Sections the signed-in admin has no scope for are hidden (the server
 * layout does the same for the nav, and each page + API route enforces its
 * own scope). A ?denied=<section> redirect from a guarded page shows a
 * plain-language notice here.
 */

const DENIED_LABELS: Record<string, string> = {
  users: "the users list",
  reports: "the reports queue",
  audit: "the audit log",
  settings: "system settings",
};

function DeniedNotice() {
  const searchParams = useSearchParams();
  const denied = searchParams.get("denied");
  if (!denied) return null;
  return (
    <p
      role="alert"
      className="rounded-md border border-amber-600/50 bg-amber-600/10 px-3 py-2 text-sm"
    >
      You don&apos;t have permission to open{" "}
      {DENIED_LABELS[denied] ?? "that section"} — ask the owner to grant it
      to you.
    </p>
  );
}

function StatCard({
  title,
  value,
  hint,
  href,
}: {
  title: string;
  value: number;
  hint?: string;
  href?: string;
}) {
  const inner = (
    <>
      <p className="text-sm font-medium text-muted-foreground">{title}</p>
      <p className="mt-1 text-3xl font-bold tabular-nums">{value}</p>
      {hint ? <p className="mt-1 text-xs text-muted-foreground">{hint}</p> : null}
    </>
  );
  return (
    <Card>
      <CardContent className="pt-6">
        {href ? (
          <Link href={href} className="block hover:underline">
            {inner}
          </Link>
        ) : (
          inner
        )}
      </CardContent>
    </Card>
  );
}

function Bars({
  title,
  entries,
}: {
  title: string;
  entries: Array<[string, number]>;
}) {
  const max = Math.max(1, ...entries.map(([, v]) => v));
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">{title}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        {entries.length === 0 ? (
          <p className="text-sm text-muted-foreground">No data yet.</p>
        ) : (
          entries.map(([label, value]) => (
            <div key={label} className="flex items-center gap-3 text-sm">
              <span className="w-28 shrink-0 truncate font-medium">{label}</span>
              <div className="h-3 flex-1 overflow-hidden rounded-full bg-secondary">
                <div
                  className="h-full rounded-full bg-primary"
                  style={{ width: `${Math.round((value / max) * 100)}%` }}
                />
              </div>
              <span className="w-12 shrink-0 text-right tabular-nums">{value}</span>
            </div>
          ))
        )}
      </CardContent>
    </Card>
  );
}

export default function AdminDashboardPage() {
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  // The signed-in admin's granted scopes (from /api/auth/me). SUPER_ADMIN
  // gets every scope; a plain ADMIN with none sees the dashboard only.
  const [scopes, setScopes] = useState<AdminScope[]>([]);
  const [isSuperAdmin, setIsSuperAdmin] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const [statsRes, meRes] = await Promise.all([
      api<AdminStats>("/api/admin/stats"),
      fetch("/api/auth/me").then((r) => r.json()).catch(() => null),
    ]);
    if (statsRes.ok && statsRes.data) setStats(statsRes.data);
    else setError(statsRes.error ?? "Could not load stats");
    const me = meRes?.user as
      | { role?: string; adminScopes?: AdminScope[] }
      | undefined;
    if (me) {
      setIsSuperAdmin(me.role === "SUPER_ADMIN");
      setScopes(me.adminScopes ?? []);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading) return <Loading label="Loading dashboard…" />;
  if (!stats) return <ErrorBox error={error ?? "Could not load stats"} />;

  const can = (scope: AdminScope) => isSuperAdmin || scopes.includes(scope);

  return (
    <div className="space-y-6">
      <Suspense>
        <DeniedNotice />
      </Suspense>
      <ErrorBox error={error} />
      {!isSuperAdmin && scopes.length === 0 ? (
        <p className="rounded-md border px-3 py-2 text-sm text-muted-foreground">
          You are an admin, but the owner hasn&apos;t granted you any
          permissions yet. The sections below will appear here once the owner
          gives you access.
        </p>
      ) : null}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard
          title="Total users"
          value={stats.users.total}
          href={can("users.view") ? "/admin/users" : undefined}
        />
        <StatCard
          title="Pending approval"
          value={stats.users.pending}
          hint={`${stats.users.signedUpLast7Days} signed up in the last 7 days`}
          href={can("users.view") ? "/admin/users?status=PENDING" : undefined}
        />
        <StatCard title="Active users" value={stats.users.active} />
        <StatCard title="Posts" value={stats.content.totalPosts} />
        <StatCard title="Comments" value={stats.content.totalComments} />
        <StatCard title="Messages" value={stats.content.totalMessages} />
        <StatCard
          title="Pending reports"
          value={stats.moderation.pendingReports}
          hint={`${stats.moderation.totalReports} reports total`}
          href={can("reports.manage") ? "/admin/reports" : undefined}
        />
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Bars title="Users by role" entries={Object.entries(stats.users.byRole).sort((a, b) => b[1] - a[1])} />
        <Bars
          title="Users by status"
          entries={Object.entries(stats.users.byStatus).sort((a, b) => b[1] - a[1])}
        />
        <Bars
          title="Reports by status"
          entries={Object.entries(stats.moderation.reportsByStatus).sort((a, b) => b[1] - a[1])}
        />
        <Bars
          title="Reports by target"
          entries={Object.entries(stats.moderation.reportsByTarget).sort((a, b) => b[1] - a[1])}
        />
      </div>

      <div className="flex flex-wrap gap-2">
        {can("users.view") ? (
          <Link
            href="/admin/users?status=PENDING"
            className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground"
          >
            Review pending users ({stats.users.pending})
          </Link>
        ) : null}
        {can("reports.manage") ? (
          <Link
            href="/admin/reports?status=PENDING"
            className="rounded-md border px-4 py-2 text-sm font-medium"
          >
            Review pending reports ({stats.moderation.pendingReports})
          </Link>
        ) : null}
        {can("audit.view") ? (
          <Link href="/admin/audit" className="rounded-md border px-4 py-2 text-sm font-medium">
            View audit log
          </Link>
        ) : null}
      </div>
    </div>
  );
}
