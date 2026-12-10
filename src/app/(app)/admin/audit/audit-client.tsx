"use client";

import { useCallback, useEffect, useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  api,
  ErrorBox,
  Loading,
  Pagination,
  fmtDateTime,
} from "@/app/(app)/admin/_components/shared";

/**
 * Audit log table — real data from GET /api/admin/audit-logs.
 * Append-only: this UI has no edit/delete actions, and no API route mutates
 * audit rows. Filter by action name (substring) and/or actor id.
 */

interface AuditRow {
  id: string;
  actorId: string | null;
  actor: { id: string; name: string | null; username: string } | null;
  action: string;
  targetType: string | null;
  targetId: string | null;
  details: Record<string, unknown> | null;
  createdAt: string;
}

interface AuditResponse {
  logs: AuditRow[];
  pagination: { page: number; pageSize: number; total: number; totalPages: number };
}

export default function AdminAuditClient() {
  const [logs, setLogs] = useState<AuditRow[]>([]);
  const [pagination, setPagination] = useState({ page: 1, pageSize: 20, total: 0, totalPages: 1 });
  const [action, setAction] = useState("");
  const [actorId, setActorId] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(
    async (page: number) => {
      setLoading(true);
      setError(null);
      const params = new URLSearchParams({ page: String(page), pageSize: "20" });
      if (action.trim()) params.set("action", action.trim());
      if (actorId.trim()) params.set("actorId", actorId.trim());
      const res = await api<AuditResponse>(`/api/admin/audit-logs?${params}`);
      if (res.ok && res.data) {
        setLogs(res.data.logs);
        setPagination(res.data.pagination);
      } else {
        setError(res.error ?? "Could not load audit log");
      }
      setLoading(false);
    },
    [action, actorId]
  );

  useEffect(() => {
    void load(1);
  }, [load]);

  return (
    <div className="space-y-4">
      <ErrorBox error={error} />

      <Card>
        <CardContent className="flex flex-col gap-3 pt-6 sm:flex-row sm:items-end">
          <div className="min-w-52 flex-1">
            <label htmlFor="action-filter" className="mb-1 block text-xs font-medium">
              Filter by action (e.g. USER_BANNED)
            </label>
            <Input
              id="action-filter"
              value={action}
              onChange={(e) => setAction(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") void load(1);
              }}
              placeholder="USER_*, REPORT_*, CONTENT_REMOVED"
            />
          </div>
          <div className="min-w-52 flex-1">
            <label htmlFor="actor-filter" className="mb-1 block text-xs font-medium">
              Filter by actor id
            </label>
            <Input
              id="actor-filter"
              value={actorId}
              onChange={(e) => setActorId(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") void load(1);
              }}
              placeholder="user id (cuid)"
            />
          </div>
          <Button onClick={() => void load(1)}>Filter</Button>
        </CardContent>
      </Card>

      {loading ? (
        <Loading label="Loading audit log…" />
      ) : logs.length === 0 ? (
        <p className="py-8 text-center text-sm text-muted-foreground">
          No audit entries match these filters.
        </p>
      ) : (
        <Card>
          <CardContent className="overflow-x-auto p-0">
            <table className="w-full min-w-[760px] text-sm">
              <thead>
                <tr className="border-b text-left text-muted-foreground">
                  <th className="px-4 py-3 font-medium">When</th>
                  <th className="px-4 py-3 font-medium">Actor</th>
                  <th className="px-4 py-3 font-medium">Action</th>
                  <th className="px-4 py-3 font-medium">Target</th>
                  <th className="px-4 py-3 font-medium">Details</th>
                </tr>
              </thead>
              <tbody>
                {logs.map((l) => (
                  <tr key={l.id} className="border-b align-top last:border-0">
                    <td className="whitespace-nowrap px-4 py-3 text-xs">{fmtDateTime(l.createdAt)}</td>
                    <td className="px-4 py-3">
                      {l.actor ? `@${l.actor.username}` : "system"}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs">{l.action}</td>
                    <td className="px-4 py-3 text-xs">
                      {l.targetType ? `${l.targetType}:${l.targetId ?? ""}` : "—"}
                    </td>
                    <td className="max-w-72 px-4 py-3 text-xs">
                      {l.details ? (
                        <code className="break-words text-muted-foreground">
                          {JSON.stringify(l.details)}
                        </code>
                      ) : (
                        "—"
                      )}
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
        {pagination.total} audit entries · Append-only: entries are never edited or deleted.
      </p>
    </div>
  );
}
