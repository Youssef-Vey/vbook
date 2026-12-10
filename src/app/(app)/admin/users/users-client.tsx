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
import {
  ADMIN_SCOPE_LABELS,
  ADMIN_SCOPE_SHORT_LABELS,
  ADMIN_SCOPES,
  type AdminScope,
} from "@/lib/admin-scopes";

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
        setError(res.error ?? "Could not load users");
      }
      setLoading(false);
    },
    [q, role, status, className]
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
        setError(data?.error ?? `Export failed (${res.status})`);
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
        err instanceof Error ? `Export failed: ${err.message}` : "Export failed"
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
      setError(res.error ?? "Action failed");
    }
    setBusyId(null);
  }

  async function remove(user: AdminUser, hard: boolean) {
    const confirmText = hard
      ? `HARD DELETE ${user.username}? This permanently deletes the user and (by cascade) their posts, comments and messages. This cannot be undone.`
      : `Soft-delete ${user.username}? Their account is banned and anonymised; the row is kept for the audit trail.`;
    if (!window.confirm(confirmText)) return;
    setBusyId(user.id);
    setError(null);
    const res = await api(`/api/admin/users/${user.id}?hard=${hard}`, {
      method: "DELETE",
    });
    if (res.ok) {
      await load(pagination.page);
    } else {
      setError(res.error ?? "Delete failed");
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
              Search name, username or email
            </label>
            <Input
              id="user-search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") void load(1);
              }}
              placeholder="e.g. youssef"
            />
          </div>
          <div>
            <label htmlFor="role-filter" className="mb-1 block text-xs font-medium">Role</label>
            <select
              id="role-filter"
              value={role}
              onChange={(e) => setRole(e.target.value)}
              className="h-10 rounded-md border border-input bg-background px-3 text-sm"
            >
              {ROLES.map((r) => (
                <option key={r || "all"} value={r}>
                  {r || "All roles"}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="status-filter" className="mb-1 block text-xs font-medium">Status</label>
            <select
              id="status-filter"
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              className="h-10 rounded-md border border-input bg-background px-3 text-sm"
            >
              {STATUSES.map((s) => (
                <option key={s || "all"} value={s}>
                  {s || "All statuses"}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="class-filter" className="mb-1 block text-xs font-medium">Class</label>
            <Input
              id="class-filter"
              value={className}
              onChange={(e) => setClassName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") void load(1);
              }}
              placeholder="e.g. AAOC201"
            />
          </div>
          <Button onClick={() => void load(1)}>Search</Button>
          <Button
            variant="outline"
            onClick={() => void exportCsv()}
            disabled={exporting}
          >
            {exporting ? "Exporting…" : "Export CSV"}
          </Button>
        </CardContent>
      </Card>

      {loading ? (
        <Loading label="Loading users…" />
      ) : users.length === 0 ? (
        <p className="py-8 text-center text-sm text-muted-foreground">
          No users match these filters.
        </p>
      ) : (
        <Card>
          <CardContent className="overflow-x-auto p-0">
            <table className="w-full min-w-[880px] text-sm">
              <thead>
                <tr className="border-b text-left text-muted-foreground">
                  <th className="px-4 py-3 font-medium">User</th>
                  <th className="px-4 py-3 font-medium">Role</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium">Class</th>
                  <th className="px-4 py-3 font-medium">Joined</th>
                  <th className="px-4 py-3 font-medium">Actions</th>
                </tr>
              </thead>
              <tbody>
                {users.map((u) => (
                  <tr key={u.id} className="border-b last:border-0">
                    <td className="px-4 py-3">
                      <div className="font-medium">{u.name ?? u.username}</div>
                      <div className="text-xs text-muted-foreground">
                        @{u.username} · {u.email}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <Badge variant="outline">{u.role}</Badge>
                        <select
                          aria-label={`Change role for ${u.username}`}
                          value={roleDrafts[u.id] ?? u.role}
                          onChange={(e) =>
                            setRoleDrafts((d) => ({ ...d, [u.id]: e.target.value as Role }))
                          }
                          className="h-8 rounded-md border border-input bg-background px-2 text-xs"
                        >
                          {(["SUPER_ADMIN", "ADMIN", "TEACHER", "STUDENT", "STAFF"] as Role[]).map(
                            (r) => (
                              <option key={r} value={r}>
                                {r}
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
                          Set role
                        </Button>
                      </div>
                      <p className="mt-1 text-[11px] text-muted-foreground">
                        ADMIN role needs SUPER_ADMIN.
                      </p>
                      {u.role === "ADMIN" && u.adminScopes.length > 0 ? (
                        <p className="mt-1 text-[11px] text-muted-foreground">
                          Permissions:{" "}
                          {u.adminScopes
                            .map(
                              (s) =>
                                ADMIN_SCOPE_SHORT_LABELS[s as AdminScope] ?? s
                            )
                            .join(" · ")}
                        </p>
                      ) : null}
                      {u.role === "ADMIN" && u.adminScopes.length === 0 ? (
                        <p className="mt-1 text-[11px] text-muted-foreground">
                          No permissions granted yet.
                        </p>
                      ) : null}
                      {(roleDrafts[u.id] ?? u.role) === "ADMIN" && isSuperAdmin ? (
                        <fieldset className="mt-2 rounded-md border p-2">
                          <legend className="px-1 text-[11px] font-medium">
                            Permissions for this admin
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
                                  {ADMIN_SCOPE_LABELS[scope]}
                                </label>
                              );
                            })}
                          </div>
                          <p className="mt-1 text-[11px] text-muted-foreground">
                            Only the owner can change these. Clearing all
                            keeps the ADMIN role, with no permissions.
                          </p>
                        </fieldset>
                      ) : null}
                    </td>
                    <td className="px-4 py-3">
                      <Badge variant={statusVariant(u.status)}>{u.status}</Badge>
                    </td>
                    <td className="px-4 py-3">{u.className ?? "—"}</td>
                    <td className="px-4 py-3">{fmtDate(u.createdAt)}</td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1.5">
                        {u.status === "PENDING" && (
                          <>
                            <Button
                              size="sm"
                              disabled={busyId === u.id}
                              onClick={() => void act(u, { action: "approve" })}
                            >
                              Approve
                            </Button>
                            <Button
                              size="sm"
                              variant="destructive"
                              disabled={busyId === u.id}
                              onClick={() =>
                                void act(
                                  u,
                                  { action: "reject", reason: "Registration rejected by admin" },
                                  `Reject ${u.username}'s registration?`
                                )
                              }
                            >
                              Reject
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
                            Suspend
                          </Button>
                        )}
                        {(u.status === "SUSPENDED" || u.status === "BANNED") && (
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={busyId === u.id}
                            onClick={() => void act(u, { action: "restore" })}
                          >
                            Restore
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
                                `Ban ${u.username}? They will not be able to sign in.`
                              )
                            }
                          >
                            Ban
                          </Button>
                        )}
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={busyId === u.id}
                          onClick={() => void remove(u, false)}
                        >
                          Delete
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="text-destructive"
                          disabled={busyId === u.id}
                          onClick={() => void remove(u, true)}
                          title="SUPER_ADMIN only — permanently deletes the row"
                        >
                          Hard delete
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
        {pagination.total} users · Soft delete bans + anonymises (row kept for the audit
        trail). Hard delete permanently removes the row and is SUPER_ADMIN-only.
      </p>
    </div>
  );
}
