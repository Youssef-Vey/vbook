"use client";

import { useCallback, useEffect, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import {
  api,
  ErrorBox,
  Loading,
  Pagination,
  fmtDate,
} from "@/app/(app)/admin/_components/shared";
import { ADMIN_SCOPES, type AdminScope } from "@/lib/admin-scopes";
import { useLocale } from "@/components/locale-provider";
import type { TranslationKey } from "@/lib/i18n/dictionaries";

const ROLE_LABELS: Record<Role, TranslationKey> = {
  SUPER_ADMIN: "admin.roleSuperAdmin",
  ADMIN: "admin.roleAdmin",
  TEACHER: "admin.roleTeacher",
  STUDENT: "admin.roleStudent",
  STAFF: "admin.roleStaff",
};

const STATUS_LABELS: Record<Status, TranslationKey> = {
  PENDING: "admin.statusPending",
  ACTIVE: "admin.statusActive",
  SUSPENDED: "admin.statusSuspended",
  BANNED: "admin.statusBanned",
};

const SCOPE_LABELS: Record<AdminScope, TranslationKey> = {
  "users.view": "admin.scopeUsersView",
  "users.approve": "admin.scopeUsersApprove",
  "users.moderate": "admin.scopeUsersModerate",
  "reports.manage": "admin.scopeReportsManage",
  "content.moderate": "admin.scopeContentModerate",
  "audit.view": "admin.scopeAuditView",
  "settings.manage": "admin.scopeSettingsManage",
};

const SCOPE_SHORT_LABELS: Record<AdminScope, TranslationKey> = {
  "users.view": "admin.scopeShortUsersView",
  "users.approve": "admin.scopeShortUsersApprove",
  "users.moderate": "admin.scopeShortUsersModerate",
  "reports.manage": "admin.reports",
  "content.moderate": "admin.scopeShortContentModerate",
  "audit.view": "admin.auditLog",
  "settings.manage": "common.settings",
};

/**
 * Admin users table — real data from GET /api/admin/users.
 * Search (name/username/email), role + status + class filters, pagination.
 * Actions call PATCH /api/admin/users/[id] (approve/reject/suspend/ban/
 * restore/change role) and DELETE (soft-delete; hard delete is
 * SUPER_ADMIN-only and asks twice). Every action is audit-logged server-side.
 * The passwordHash column is never returned by the API, so it cannot leak
 * into this table.
 */

type Role = "SUPER_ADMIN" | "ADMIN" | "TEACHER" | "STUDENT" | "STAFF";
type Status = "PENDING" | "ACTIVE" | "SUSPENDED" | "BANNED";

interface AdminUser {
  id: string;
  name: string | null;
  username: string;
  email: string;
  emailVerified: string | null;
  schoolId: string | null;
  className: string | null;
  role: Role;
  status: Status;
  adminScopes: string[];
  createdAt: string;
}

interface UsersResponse {
  users: AdminUser[];
  pagination: { page: number; pageSize: number; total: number; totalPages: number };
}

const ROLES: Array<Role | ""> = ["", "SUPER_ADMIN", "ADMIN", "TEACHER", "STUDENT", "STAFF"];
const STATUSES: Array<Status | ""> = ["", "PENDING", "ACTIVE", "SUSPENDED", "BANNED"];

function statusVariant(status: Status): "default" | "secondary" | "destructive" | "outline" {
  switch (status) {
    case "ACTIVE":
      return "default";
    case "PENDING":
      return "secondary";
    case "SUSPENDED":
      return "outline";
    case "BANNED":
      return "destructive";
  }
}

export default function AdminUsersClient() {
  const { locale, t } = useLocale();
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [pagination, setPagination] = useState({ page: 1, pageSize: 20, total: 0, totalPages: 1 });
  const [q, setQ] = useState("");
  const [role, setRole] = useState("");
  const [status, setStatus] = useState("");
  const [className, setClassName] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [roleDrafts, setRoleDrafts] = useState<Record<string, Role>>({});
  // Draft permission sets, only shown when the draft role is ADMIN and
  // the viewer is the owner (SUPER_ADMIN — the only role that may grant
  // scopes). Keyed by user id; initialised from the user's current scopes.
  const [scopeDrafts, setScopeDrafts] = useState<Record<string, AdminScope[]>>({});
  // The viewer is the owner (SUPER_ADMIN) only — fetched once so the
  // permission editor is only offered to someone who may actually use it.
  const [isSuperAdmin, setIsSuperAdmin] = useState(false);

  // Honour ?status= / ?role= links from the dashboard (read on mount only).
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const s = params.get("status");
    const r = params.get("role");
    if (s) setStatus(s);
    if (r) setRole(r);
    fetch("/api/auth/me")
      .then((r) => r.json())
      .then((data: { user?: { role?: string } }) => {
        setIsSuperAdmin(data?.user?.role === "SUPER_ADMIN");
      })
      .catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const load = useCallback(
    async (page: number) => {
      setLoading(true);
      setError(null);
      const params = new URLSearchParams({ page: String(page), pageSize: "20" });
      if (q.trim()) params.set("q", q.trim());
      if (role) params.set("role", role);
      if (status) params.set("status", status);
      if (className.trim()) params.set("className", className.trim());
      const res = await api<UsersResponse>(`/api/admin/users?${params}`);
      if (res.ok && res.data) {
        setUsers(res.data.users);
        setPagination(res.data.pagination);
      } else {
        setError(res.error ?? t("admin.loadUsersError"));
      }
      setLoading(false);
    },
    [q, role, status, className, t]
  );

  useEffect(() => {
    void load(1);
  }, [load]);

  /**
   * Download the users matching the current filters as a CSV file
   * (GET /api/admin/users/export). The filename comes from the server's
   * Content-Disposition header when present.
   */
  async function exportCsv() {
    setExporting(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (q.trim()) params.set("q", q.trim());
      if (role) params.set("role", role);
      if (status) params.set("status", status);
      if (className.trim()) params.set("className", className.trim());
      const res = await fetch(`/api/admin/users/export?${params}`);
      if (!res.ok) {
        const data = (await res.json().catch(() => null)) as {
          error?: string;
        } | null;
        setError(data?.error ?? t("admin.exportFailedStatus", { status: res.status }));
        return;
      }
      const filename =
        res.headers
          .get("Content-Disposition")
          ?.match(/filename="([^"]+)"/)?.[1] ?? "veebook-users.csv";
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(
        err instanceof Error
          ? t("admin.exportFailedDetail", { message: err.message })
          : t("admin.exportFailed")
      );
    } finally {
      setExporting(false);
    }
  }

  async function act(
    user: AdminUser,
    body: Record<string, unknown>,
    confirmText?: string
  ) {
    if (confirmText && !window.confirm(confirmText)) return;
    setBusyId(user.id);
    setError(null);
    const res = await api<{ user: AdminUser }>(`/api/admin/users/${user.id}`, {
      method: "PATCH",
      body: JSON.stringify(body),
    });
    if (res.ok) {
      await load(pagination.page);
    } else {
      setError(res.error ?? t("admin.actionFailed"));
    }
    setBusyId(null);
  }

  async function remove(user: AdminUser, hard: boolean) {
    const confirmText = hard
      ? t("admin.hardDeleteConfirm", { username: user.username })
      : t("admin.softDeleteConfirm", { username: user.username });
    if (!window.confirm(confirmText)) return;
    setBusyId(user.id);
    setError(null);
    const res = await api(`/api/admin/users/${user.id}?hard=${hard}`, {
      method: "DELETE",
    });
    if (res.ok) {
      await load(pagination.page);
    } else {
      setError(res.error ?? t("admin.deleteFailed"));
    }
    setBusyId(null);
  }

  return (
    <div className="space-y-4">
      <ErrorBox error={error} />

      <Card>
        <CardContent className="flex flex-col gap-3 pt-6 sm:flex-row sm:flex-wrap sm:items-end">
          <div className="min-w-52 flex-1">
            <label htmlFor="user-search" className="mb-1 block text-xs font-medium">
              {t("admin.searchUsersLabel")}
            </label>
            <Input
              id="user-search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") void load(1);
              }}
              placeholder={t("admin.searchUsersPlaceholder")}
            />
          </div>
          <div>
            <label htmlFor="role-filter" className="mb-1 block text-xs font-medium">{t("admin.role")}</label>
            <select
              id="role-filter"
              value={role}
              onChange={(e) => setRole(e.target.value)}
              className="h-10 rounded-md border border-input bg-background px-3 text-sm"
            >
              {ROLES.map((r) => (
                <option key={r || "all"} value={r}>
                  {r ? t(ROLE_LABELS[r]) : t("admin.allRoles")}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="status-filter" className="mb-1 block text-xs font-medium">{t("admin.status")}</label>
            <select
              id="status-filter"
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              className="h-10 rounded-md border border-input bg-background px-3 text-sm"
            >
              {STATUSES.map((s) => (
                <option key={s || "all"} value={s}>
                  {s ? t(STATUS_LABELS[s]) : t("admin.allStatuses")}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="class-filter" className="mb-1 block text-xs font-medium">{t("admin.class")}</label>
            <Input
              id="class-filter"
              value={className}
              onChange={(e) => setClassName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") void load(1);
              }}
              placeholder={t("admin.classPlaceholder")}
            />
          </div>
          <Button onClick={() => void load(1)}>{t("common.search")}</Button>
          <Button
            variant="outline"
            onClick={() => void exportCsv()}
            disabled={exporting}
          >
            {exporting ? t("admin.exporting") : t("admin.exportCsv")}
          </Button>
        </CardContent>
      </Card>

      {loading ? (
        <Loading label={t("admin.loadingUsers")} />
      ) : users.length === 0 ? (
        <p className="py-8 text-center text-sm text-muted-foreground">
          {t("admin.noUsersMatch")}
        </p>
      ) : (
        <Card>
          <CardContent className="overflow-x-auto p-0">
            <table className="w-full min-w-[880px] text-sm">
              <thead>
                <tr className="border-b text-start text-muted-foreground">
                  <th className="px-4 py-3 font-medium">{t("admin.user")}</th>
                  <th className="px-4 py-3 font-medium">{t("admin.role")}</th>
                  <th className="px-4 py-3 font-medium">{t("admin.status")}</th>
                  <th className="px-4 py-3 font-medium">{t("admin.class")}</th>
                  <th className="px-4 py-3 font-medium">{t("admin.joined")}</th>
                  <th className="px-4 py-3 font-medium">{t("admin.actions")}</th>
                </tr>
              </thead>
              <tbody>
                {users.map((u) => (
                  <tr key={u.id} className="border-b last:border-0">
                    <td className="px-4 py-3">
                      <div className="font-medium">{u.name ?? u.username}</div>
                      <div className="text-xs text-muted-foreground" dir="ltr">
                        @{u.username} · {u.email}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <Badge variant="outline">{t(ROLE_LABELS[u.role])}</Badge>
                        <select
                          aria-label={t("admin.changeRoleFor", { username: u.username })}
                          value={roleDrafts[u.id] ?? u.role}
                          onChange={(e) =>
                            setRoleDrafts((d) => ({ ...d, [u.id]: e.target.value as Role }))
                          }
                          className="h-8 rounded-md border border-input bg-background px-2 text-xs"
                        >
                          {(["SUPER_ADMIN", "ADMIN", "TEACHER", "STUDENT", "STAFF"] as Role[]).map(
                            (r) => (
                              <option key={r} value={r}>
                                {t(ROLE_LABELS[r])}
                              </option>
                            )
                          )}
                        </select>
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={
                            busyId === u.id ||
                            !(
                              (roleDrafts[u.id] ?? u.role) !== u.role ||
                              ((roleDrafts[u.id] ?? u.role) === "ADMIN" &&
                                isSuperAdmin &&
                                JSON.stringify(
                                  [...(scopeDrafts[u.id] ?? (u.adminScopes as AdminScope[]))].sort()
                                ) !==
                                  JSON.stringify([...(u.adminScopes as AdminScope[])].sort()))
                            )
                          }
                          onClick={() =>
                            void act(u, {
                              action: "changeRole",
                              role: roleDrafts[u.id] ?? u.role,
                              ...((roleDrafts[u.id] ?? u.role) === "ADMIN" && isSuperAdmin
                                ? {
                                    adminScopes:
                                      scopeDrafts[u.id] ?? (u.adminScopes as AdminScope[]),
                                  }
                                : {}),
                            })
                          }
                        >
                          {t("admin.setRole")}
                        </Button>
                      </div>
                      <p className="mt-1 text-[11px] text-muted-foreground">
                        {t("admin.adminNeedsSuper")}
                      </p>
                      {u.role === "ADMIN" && u.adminScopes.length > 0 ? (
                        <p className="mt-1 text-[11px] text-muted-foreground">
                          {t("admin.permissionsList", {
                            list: u.adminScopes
                              .map((s) =>
                                SCOPE_SHORT_LABELS[s as AdminScope]
                                  ? t(SCOPE_SHORT_LABELS[s as AdminScope])
                                  : s
                              )
                              .join(" · "),
                          })}
                        </p>
                      ) : null}
                      {u.role === "ADMIN" && u.adminScopes.length === 0 ? (
                        <p className="mt-1 text-[11px] text-muted-foreground">
                          {t("admin.noPermissionsGranted")}
                        </p>
                      ) : null}
                      {(roleDrafts[u.id] ?? u.role) === "ADMIN" && isSuperAdmin ? (
                        <fieldset className="mt-2 rounded-md border p-2">
                          <legend className="px-1 text-[11px] font-medium">
                            {t("admin.permissionsForAdmin")}
                          </legend>
                          <div className="space-y-1">
                            {ADMIN_SCOPES.map((scope) => {
                              const current =
                                scopeDrafts[u.id] ?? (u.adminScopes as AdminScope[]);
                              return (
                                <label
                                  key={scope}
                                  className="flex cursor-pointer items-center gap-2 text-xs"
                                >
                                  <input
                                    type="checkbox"
                                    checked={current.includes(scope)}
                                    onChange={() =>
                                      setScopeDrafts((d) => ({
                                        ...d,
                                        [u.id]: current.includes(scope)
                                          ? current.filter((s) => s !== scope)
                                          : [...current, scope],
                                      }))
                                    }
                                  />
                                  {t(SCOPE_LABELS[scope])}
                                </label>
                              );
                            })}
                          </div>
                          <p className="mt-1 text-[11px] text-muted-foreground">
                            {t("admin.onlyOwnerScopes")}
                          </p>
                        </fieldset>
                      ) : null}
                    </td>
                    <td className="px-4 py-3">
                      <Badge variant={statusVariant(u.status)}>{t(STATUS_LABELS[u.status])}</Badge>
                    </td>
                    <td className="px-4 py-3">{u.className ?? "—"}</td>
                    <td className="px-4 py-3">{fmtDate(u.createdAt, locale)}</td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1.5">
                        {u.status === "PENDING" && (
                          <>
                            <Button
                              size="sm"
                              disabled={busyId === u.id}
                              onClick={() => void act(u, { action: "approve" })}
                            >
                              {t("admin.approve")}
                            </Button>
                            <Button
                              size="sm"
                              variant="destructive"
                              disabled={busyId === u.id}
                              onClick={() =>
                                void act(
                                  u,
                                  { action: "reject", reason: t("admin.rejectReason") },
                                  t("admin.rejectConfirm", { username: u.username })
                                )
                              }
                            >
                              {t("admin.reject")}
                            </Button>
                          </>
                        )}
                        {u.status === "ACTIVE" && (
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={busyId === u.id}
                            onClick={() => void act(u, { action: "suspend" })}
                          >
                            {t("admin.suspend")}
                          </Button>
                        )}
                        {(u.status === "SUSPENDED" || u.status === "BANNED") && (
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={busyId === u.id}
                            onClick={() => void act(u, { action: "restore" })}
                          >
                            {t("admin.restore")}
                          </Button>
                        )}
                        {u.status !== "BANNED" && (
                          <Button
                            size="sm"
                            variant="destructive"
                            disabled={busyId === u.id}
                            onClick={() =>
                              void act(
                                u,
                                { action: "ban" },
                                t("admin.banConfirm", { username: u.username })
                              )
                            }
                          >
                            {t("admin.ban")}
                          </Button>
                        )}
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={busyId === u.id}
                          onClick={() => void remove(u, false)}
                        >
                          {t("common.delete")}
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="text-destructive"
                          disabled={busyId === u.id}
                          onClick={() => void remove(u, true)}
                          title={t("admin.hardDeleteTitle")}
                        >
                          {t("admin.hardDelete")}
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}

      <Pagination
        page={pagination.page}
        totalPages={pagination.totalPages}
        onPage={(p) => void load(p)}
      />
      <p className="text-xs text-muted-foreground">
        {t(
          pagination.total === 1 ? "admin.usersFooterOne" : "admin.usersFooterOther",
          { count: pagination.total }
        )}
      </p>
    </div>
  );
}
