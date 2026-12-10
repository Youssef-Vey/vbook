import { NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { z } from "zod";
import { db } from "@/lib/db";
import { paginationMeta, parsePagination } from "@/lib/admin";
import {
  adminErrorResponse,
  adminRateLimitResponse,
  requireScopeContext,
} from "@/app/api/admin/_helpers";

/**
 * GET /api/admin/audit-logs?actorId=&action=&page=&pageSize=
 * Paginated audit log, newest first. Admin-only. Read-only: nothing in this
 * codebase ever updates or deletes an AuditLog row.
 */

const querySchema = z.object({
  actorId: z.string().trim().max(100).optional(),
  action: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().min(1).optional().default(1),
  pageSize: z.coerce.number().int().min(1).max(100).optional().default(20),
});

export async function GET(req: Request) {
  try {
    const admin = await requireScopeContext("audit.view");
    const limited = adminRateLimitResponse(admin.userId);
    if (limited) return limited;

    const url = new URL(req.url);
    const parsed = querySchema.safeParse({
      actorId: url.searchParams.get("actorId") ?? undefined,
      action: url.searchParams.get("action") ?? undefined,
      page: url.searchParams.get("page") ?? undefined,
      pageSize: url.searchParams.get("pageSize") ?? undefined,
    });
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid query", issues: parsed.error.issues },
        { status: 400 }
      );
    }
    const { actorId, action, page, pageSize } = parsed.data;
    const { skip } = parsePagination(
      new URLSearchParams({ page: String(page), pageSize: String(pageSize) })
    );

    const where: Prisma.AuditLogWhereInput = {};
    if (actorId) where.actorId = actorId;
    if (action) where.action = { contains: action, mode: "insensitive" };

    const [logs, total] = await db.$transaction([
      db.auditLog.findMany({
        where,
        include: {
          actor: { select: { id: true, name: true, username: true } },
        },
        orderBy: { createdAt: "desc" },
        skip,
        take: pageSize,
      }),
      db.auditLog.count({ where }),
    ]);

    return NextResponse.json({
      logs,
      pagination: paginationMeta(total, page, pageSize),
    });
  } catch (error) {
    return adminErrorResponse(error);
  }
}
