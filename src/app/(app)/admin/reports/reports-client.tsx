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
import { useLocale } from "@/components/locale-provider";
import type { TranslationKey } from "@/lib/i18n/dictionaries";

const STATUS_LABELS: Record<ReportStatus, TranslationKey> = {
  PENDING: "admin.statusPending",
  REVIEWED: "admin.statusReviewed",
  RESOLVED: "admin.statusResolved",
  DISMISSED: "admin.statusDismissed",
};

const TARGET_LABELS: Record<Report["targetType"], TranslationKey> = {
  POST: "admin.targetPost",
  COMMENT: "admin.targetComment",
  USER: "admin.targetUser",
  MESSAGE: "admin.targetMessage",
};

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
  const { locale, t } = useLocale();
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
    else onError(res.error ?? t("admin.couldNotUpdateReport"));
    setBusy(false);
  }

  const isOpen = report.status === "PENDING" || report.status === "REVIEWED";

  return (
    <Card>
      <CardContent className="space-y-3 pt-6">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant={statusVariant(report.status)}>{t(STATUS_LABELS[report.status])}</Badge>
              <Badge variant="outline">{t(TARGET_LABELS[report.targetType])}</Badge>
              <span className="text-xs text-muted-foreground">
                {t("admin.reportedBy", {
                  date: fmtDateTime(report.createdAt, locale),
                  username: report.reporter.username,
                })}
              </span>
            </div>
            <p className="mt-2 text-sm">
              <span className="font-medium">{t("admin.reason")} </span>
              {report.reason}
            </p>
          </div>
          {report.resolvedBy && (
            <p className="text-xs text-muted-foreground">
              {t(
                report.status === "DISMISSED"
                  ? "admin.dismissedBy"
                  : "admin.resolvedBy",
                { username: report.resolvedBy.username }
              )}
              {report.resolvedAt
                ? ` · ${fmtDateTime(report.resolvedAt, locale)}`
                : ""}
            </p>
          )}
        </div>

        <div className="rounded-md bg-secondary/60 px-3 py-2 text-sm">
          {report.targetPreview ? (
            <>
              <span className="font-medium">
                {t("admin.targetBy", {
                  kind: TARGET_LABELS[
                    report.targetPreview.kind as Report["targetType"]
                  ]
                    ? t(
                        TARGET_LABELS[
                          report.targetPreview.kind as Report["targetType"]
                        ]
                      )
                    : report.targetPreview.kind,
                  username: report.targetPreview.authorUsername,
                })}{" "}
              </span>
              {report.targetPreview.snippet}
            </>
          ) : (
            <span className="text-muted-foreground">
              {t("admin.contentGone")}
            </span>
          )}
          <span className="block text-xs text-muted-foreground">{t("admin.targetId", { id: report.targetId })}</span>
        </div>

        {isOpen && (
          <div className="space-y-2">
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={t("admin.moderationNotePlaceholder")}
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
              {t("admin.removeWhenResolving")}{" "}
              {report.targetType === "USER"
                ? t("admin.removeBansUser")
                : t("admin.removeDeletesContent")}
            </label>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" disabled={busy} onClick={() => void decide("RESOLVED")}>
                {t("admin.resolve")}
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={busy}
                onClick={() => void decide("DISMISSED")}
              >
                {t("admin.dismiss")}
              </Button>
              <Button
                size="sm"
                variant="ghost"
                disabled={busy}
                onClick={() => void decide("REVIEWED")}
              >
                {t("admin.markReviewed")}
              </Button>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export default function AdminReportsClient() {
  const { t } = useLocale();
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
        setError(res.error ?? t("admin.loadReportsError"));
      }
      setLoading(false);
    },
    [status, targetType, t]
  );

  useEffect(() => {
    void load(1);
  }, [load]);

  return (
    <div className="space-y-4">
      <ErrorBox error={error} />

      <div className="flex flex-wrap gap-3">
        <label className="flex items-center gap-2 text-sm">
          {t("admin.status")}
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className="h-10 rounded-md border border-input bg-background px-3 text-sm"
          >
            <option value="">{t("admin.all")}</option>
            <option value="PENDING">{t("admin.statusPending")}</option>
            <option value="REVIEWED">{t("admin.statusReviewed")}</option>
            <option value="RESOLVED">{t("admin.statusResolved")}</option>
            <option value="DISMISSED">{t("admin.statusDismissed")}</option>
          </select>
        </label>
        <label className="flex items-center gap-2 text-sm">
          {t("admin.target")}
          <select
            value={targetType}
            onChange={(e) => setTargetType(e.target.value)}
            className="h-10 rounded-md border border-input bg-background px-3 text-sm"
          >
            <option value="">{t("admin.all")}</option>
            <option value="POST">{t("admin.targetPost")}</option>
            <option value="COMMENT">{t("admin.targetComment")}</option>
            <option value="USER">{t("admin.targetUser")}</option>
            <option value="MESSAGE">{t("admin.targetMessage")}</option>
          </select>
        </label>
      </div>

      {loading ? (
        <Loading label={t("admin.loadingReports")} />
      ) : reports.length === 0 ? (
        <p className="py-8 text-center text-sm text-muted-foreground">
          {t("admin.noReportsMatch")}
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
      <p className="text-xs text-muted-foreground">
        {t(
          pagination.total === 1
            ? "admin.reportsFooterOne"
            : "admin.reportsFooterOther",
          { count: pagination.total }
        )}
      </p>
    </div>
  );
}
