"use client";

import { useCallback, useEffect, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  api,
  ErrorBox,
  Loading,
  Pagination,
  fmtDateTime,
} from "@/app/(app)/admin/_components/shared";

/**
 * Moderation queue — real data from GET /api/admin/reports.
 * Resolve / dismiss / mark reviewed via PATCH /api/admin/reports/[id].
 * "Remove reported content" deletes the post/comment/message (or bans the
 * reported user); the decision is kept in the AuditLog even after deletion.
 */

type ReportStatus = "PENDING" | "REVIEWED" | "RESOLVED" | "DISMISSED";

interface TargetPreview {
  kind: string;
  snippet: string;
  authorName: string;
  authorUsername: string;
}

interface Report {
  id: string;
  reporterId: string;
  reporter: { id: string; name: string | null; username: string };
  targetType: "POST" | "COMMENT" | "USER" | "MESSAGE";
  targetId: string;
  reason: string;
  status: ReportStatus;
  createdAt: string;
  resolvedAt: string | null;
  resolvedBy: { id: string; name: string | null; username: string } | null;
  targetPreview: TargetPreview | null;
}

interface ReportsResponse {
  reports: Report[];
  pagination: { page: number; pageSize: number; total: number; totalPages: number };
}

function statusVariant(status: ReportStatus): "default" | "secondary" | "destructive" | "outline" {
  switch (status) {
    case "PENDING":
      return "destructive";
    case "REVIEWED":
      return "secondary";
    case "RESOLVED":
      return "default";
    case "DISMISSED":
      return "outline";
  }
}

function ReportCard({
  report,
  onChanged,
  onError,
}: {
  report: Report;
  onChanged: () => void;
  onError: (msg: string) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [removeContent, setRemoveContent] = useState(false);
  const [note, setNote] = useState("");

  async function decide(status: "REVIEWED" | "RESOLVED" | "DISMISSED") {
    setBusy(true);
    const res = await api(`/api/admin/reports/${report.id}`, {
      method: "PATCH",
      body: JSON.stringify({
        status,
        note: note.trim() || undefined,
        removeContent: status === "RESOLVED" ? removeContent : false,
        banUser: false,
      }),
    });
    if (res.ok) onChanged();
    else onError(res.error ?? "Could not update report");
    setBusy(false);
  }

  const isOpen = report.status === "PENDING" || report.status === "REVIEWED";

  return (
    <Card>
      <CardContent className="space-y-3 pt-6">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant={statusVariant(report.status)}>{report.status}</Badge>
              <Badge variant="outline">{report.targetType}</Badge>
              <span className="text-xs text-muted-foreground">
                reported {fmtDateTime(report.createdAt)} by @{report.reporter.username}
              </span>
            </div>
            <p className="mt-2 text-sm">
              <span className="font-medium">Reason: </span>
              {report.reason}
            </p>
          </div>
          {report.resolvedBy && (
            <p className="text-xs text-muted-foreground">
              {report.status === "DISMISSED" ? "Dismissed" : "Resolved"} by @
              {report.resolvedBy.username}
              {report.resolvedAt ? ` · ${fmtDateTime(report.resolvedAt)}` : ""}
            </p>
          )}
        </div>

        <div className="rounded-md bg-secondary/60 px-3 py-2 text-sm">
          {report.targetPreview ? (
            <>
              <span className="font-medium">
                {report.targetPreview.kind} by @{report.targetPreview.authorUsername}:{" "}
              </span>
              {report.targetPreview.snippet}
            </>
          ) : (
            <span className="text-muted-foreground">
              Reported content no longer exists (already deleted).
            </span>
          )}
          <span className="block text-xs text-muted-foreground">Target id: {report.targetId}</span>
        </div>

        {isOpen && (
          <div className="space-y-2">
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Moderation note (optional, stored in the audit log)"
              maxLength={1000}
              className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
            />
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={removeContent}
                onChange={(e) => setRemoveContent(e.target.checked)}
                disabled={report.targetPreview === null}
              />
              Remove reported content when resolving
              {report.targetType === "USER"
                ? " (bans the user — never deletes them)"
                : " (deletes the post / comment / message)"}
            </label>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" disabled={busy} onClick={() => void decide("RESOLVED")}>
                Resolve
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={busy}
                onClick={() => void decide("DISMISSED")}
              >
                Dismiss
              </Button>
              <Button
                size="sm"
                variant="ghost"
                disabled={busy}
                onClick={() => void decide("REVIEWED")}
              >
                Mark reviewed
              </Button>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export default function AdminReportsClient() {
  const [reports, setReports] = useState<Report[]>([]);
  const [pagination, setPagination] = useState({ page: 1, pageSize: 20, total: 0, totalPages: 1 });
  const [status, setStatus] = useState("PENDING");
  const [targetType, setTargetType] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const s = params.get("status");
    if (s) setStatus(s);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const load = useCallback(
    async (page: number) => {
      setLoading(true);
      setError(null);
      const params = new URLSearchParams({ page: String(page), pageSize: "20" });
      if (status) params.set("status", status);
      if (targetType) params.set("targetType", targetType);
      const res = await api<ReportsResponse>(`/api/admin/reports?${params}`);
      if (res.ok && res.data) {
        setReports(res.data.reports);
        setPagination(res.data.pagination);
      } else {
        setError(res.error ?? "Could not load reports");
      }
      setLoading(false);
    },
    [status, targetType]
  );

  useEffect(() => {
    void load(1);
  }, [load]);

  return (
    <div className="space-y-4">
      <ErrorBox error={error} />

      <div className="flex flex-wrap gap-3">
        <label className="flex items-center gap-2 text-sm">
          Status
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className="h-10 rounded-md border border-input bg-background px-3 text-sm"
          >
            <option value="">All</option>
            <option value="PENDING">PENDING</option>
            <option value="REVIEWED">REVIEWED</option>
            <option value="RESOLVED">RESOLVED</option>
            <option value="DISMISSED">DISMISSED</option>
          </select>
        </label>
        <label className="flex items-center gap-2 text-sm">
          Target
          <select
            value={targetType}
            onChange={(e) => setTargetType(e.target.value)}
            className="h-10 rounded-md border border-input bg-background px-3 text-sm"
          >
            <option value="">All</option>
            <option value="POST">POST</option>
            <option value="COMMENT">COMMENT</option>
            <option value="USER">USER</option>
            <option value="MESSAGE">MESSAGE</option>
          </select>
        </label>
      </div>

      {loading ? (
        <Loading label="Loading reports…" />
      ) : reports.length === 0 ? (
        <p className="py-8 text-center text-sm text-muted-foreground">
          No reports match these filters.
        </p>
      ) : (
        <div className="space-y-4">
          {reports.map((r) => (
            <ReportCard
              key={r.id}
              report={r}
              onChanged={() => void load(pagination.page)}
              onError={setError}
            />
          ))}
        </div>
      )}

      <Pagination
        page={pagination.page}
        totalPages={pagination.totalPages}
        onPage={(p) => void load(p)}
      />
      <p className="text-xs text-muted-foreground">{pagination.total} reports total.</p>
    </div>
  );
}
