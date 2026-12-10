import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import {
  buildAdminUserWhere,
  publicUserSelect,
} from "@/lib/admin";
import { toCsv } from "@/lib/csv";
import { adminUserQuerySchema } from "@/lib/validations/admin";
import {
  adminErrorResponse,
  adminRateLimitResponse,
  requireScopeContext,
} from "@/app/api/admin/_helpers";

/** Max rows in one export — the file is built in memory, so stay bounded. */
export const EXPORT_MAX_ROWS = 5000;

export const CSV_HEADERS = [
  "name",
  "username",
  "email",
  "branch",
  "class",
  "role",
  "status",
  "registered_at",
] as const;

/**
 * GET /api/admin/users/export?q=&role=&status=&className=
 * CSV download of ALL users matching the admin's current filters
 * (same filters, same validation and same `where` as the paginated list
 * in ../route.ts — buildAdminUserWhere is shared so the two can never
 * drift apart). No pagination; capped at EXPORT_MAX_ROWS rows.
 *
 * SECURITY: the select is `publicUserSelect` — the passwordHash column is
 * never returned and can never appear in the file. Requires the
 * users.view scope, same as the users table.
 *
 * Response: text/csv attachment, veebook-users-YYYY-MM-DD.csv.
 */
export async function GET(req: Request) {
  try {
    const admin = await requireScopeContext("users.view");
    const limited = adminRateLimitResponse(admin.userId);
    if (limited) return limited;

    const url = new URL(req.url);
    const parsed = adminUserQuerySchema.safeParse({
      q: url.searchParams.get("q") ?? undefined,
      role: url.searchParams.get("role") ?? undefined,
      status: url.searchParams.get("status") ?? undefined,
      className: url.searchParams.get("className") ?? undefined,
      page: url.searchParams.get("page") ?? undefined,
      pageSize: url.searchParams.get("pageSize") ?? undefined,
    });
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid query", issues: parsed.error.issues },
        { status: 400 }
      );
    }
    const { q, role, status, className } = parsed.data;

    const users = await db.user.findMany({
      where: buildAdminUserWhere({ q, role, status, className }),
      select: publicUserSelect,
      orderBy: { createdAt: "desc" },
      take: EXPORT_MAX_ROWS,
    });

    const csv = toCsv(
      [...CSV_HEADERS],
      users.map((u) => [
        u.name ?? "",
        u.username,
        u.email,
        u.department ?? "",
        u.className ?? "",
        u.role,
        u.status,
        u.createdAt.toISOString(),
      ])
    );

    const stamp = new Date().toISOString().slice(0, 10);
    return new NextResponse(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="veebook-users-${stamp}.csv"`,
      },
    });
  } catch (error) {
    return adminErrorResponse(error);
  }
}
