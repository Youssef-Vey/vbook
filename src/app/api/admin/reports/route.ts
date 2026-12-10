import { NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { paginationMeta, parsePagination } from "@/lib/admin";
import { adminReportQuerySchema } from "@/lib/validations/admin";
import {
  adminErrorResponse,
  adminRateLimitResponse,
  requireScopeContext,
} from "@/app/api/admin/_helpers";

/**
 * GET /api/admin/reports?status=&targetType=&page=&pageSize=
 * Moderation queue. Admin-only. Defaults to PENDING first (newest first
 * within each status is not assumed — explicit order: PENDING, REVIEWED,
 * then the rest, newest first).
 *
 * Each report carries `targetPreview` so moderators can judge without a
 * second request:
 * - POST/COMMENT/MESSAGE: { kind, snippet (first 200 chars), authorName }
 * - USER: { kind, snippet: "@username — name", authorName: name }
 * A missing target (already deleted) yields targetPreview: null — the
 * report can still be resolved/dismissed.
 */

const reporterSelect = {
  id: true,
  name: true,
  username: true,
  avatarUrl: true,
} as const;

export async function GET(req: Request) {
  try {
    const admin = await requireScopeContext("reports.manage");
    const limited = adminRateLimitResponse(admin.userId);
    if (limited) return limited;

    const url = new URL(req.url);
    const parsed = adminReportQuerySchema.safeParse({
      status: url.searchParams.get("status") ?? undefined,
      targetType: url.searchParams.get("targetType") ?? undefined,
      page: url.searchParams.get("page") ?? undefined,
      pageSize: url.searchParams.get("pageSize") ?? undefined,
    });
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid query", issues: parsed.error.issues },
        { status: 400 }
      );
    }
    const { status, targetType, page, pageSize } = parsed.data;
    const { skip } = parsePagination(
      new URLSearchParams({ page: String(page), pageSize: String(pageSize) })
    );

    const where: Prisma.ReportWhereInput = {};
    if (status) where.status = status;
    if (targetType) where.targetType = targetType;

    const [reports, total] = await db.$transaction([
      db.report.findMany({
        where,
        include: {
          reporter: { select: reporterSelect },
          resolvedBy: { select: reporterSelect },
        },
        orderBy: [{ status: "asc" }, { createdAt: "desc" }],
        skip,
        take: pageSize,
      }),
      db.report.count({ where }),
    ]);

    // Target previews — one batched lookup per type present in the page.
    const postIds = reports.filter((r) => r.targetType === "POST").map((r) => r.targetId);
    const commentIds = reports.filter((r) => r.targetType === "COMMENT").map((r) => r.targetId);
    const messageIds = reports.filter((r) => r.targetType === "MESSAGE").map((r) => r.targetId);
    const userIds = reports.filter((r) => r.targetType === "USER").map((r) => r.targetId);
    const [posts, comments, messages, users] = await Promise.all([
      postIds.length
        ? db.post.findMany({
            where: { id: { in: postIds } },
            select: { id: true, content: true, author: { select: { name: true, username: true } } },
          })
        : Promise.resolve([]),
      commentIds.length
        ? db.comment.findMany({
            where: { id: { in: commentIds } },
            select: { id: true, content: true, author: { select: { name: true, username: true } } },
          })
        : Promise.resolve([]),
      messageIds.length
        ? db.message.findMany({
            where: { id: { in: messageIds } },
            select: { id: true, content: true, sender: { select: { name: true, username: true } } },
          })
        : Promise.resolve([]),
      userIds.length
        ? db.user.findMany({
            where: { id: { in: userIds } },
            select: { id: true, name: true, username: true, status: true, role: true },
          })
        : Promise.resolve([]),
    ]);

    const snippet = (text: string) =>
      text.length > 200 ? `${text.slice(0, 200)}…` : text;
    const previewById = new Map<string, unknown>();
    for (const p of posts)
      previewById.set(p.id, {
        kind: "POST",
        snippet: snippet(p.content),
        authorName: p.author.name ?? p.author.username,
        authorUsername: p.author.username,
      });
    for (const c of comments)
      previewById.set(c.id, {
        kind: "COMMENT",
        snippet: snippet(c.content),
        authorName: c.author.name ?? c.author.username,
        authorUsername: c.author.username,
      });
    for (const m of messages)
      previewById.set(m.id, {
        kind: "MESSAGE",
        snippet: snippet(m.content),
        authorName: m.sender.name ?? m.sender.username,
        authorUsername: m.sender.username,
      });
    for (const u of users)
      previewById.set(u.id, {
        kind: "USER",
        snippet: `@${u.username}${u.name ? ` — ${u.name}` : ""} (${u.status}, ${u.role})`,
        authorName: u.name ?? u.username,
        authorUsername: u.username,
      });

    return NextResponse.json({
      reports: reports.map((r) => ({
        ...r,
        targetPreview: previewById.get(r.targetId) ?? null,
      })),
      pagination: paginationMeta(total, page, pageSize),
    });
  } catch (error) {
    return adminErrorResponse(error);
  }
}
