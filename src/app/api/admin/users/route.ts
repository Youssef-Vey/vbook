import { NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import {
  paginationMeta,
  parsePagination,
  publicUserSelect,
} from "@/lib/admin";
import { adminUserQuerySchema } from "@/lib/validations/admin";
import {
  adminErrorResponse,
  adminRateLimitResponse,
  requireScopeContext,
} from "@/app/api/admin/_helpers";

/**
 * GET /api/admin/users?q=&role=&status=&className=&page=&pageSize=
 * Paginated user list for the admin users table. Admin-only.
 *
 * `q` matches name, username or email (case-insensitive, Prisma `contains`
 * with mode "insensitive" — parameterised, no raw SQL).
 *
 * SECURITY: the select is `publicUserSelect` (src/lib/admin.ts) — the
 * passwordHash column is never returned. Admins never see passwords.
 *
 * Response: { users: [...], pagination: { page, pageSize, total, totalPages } }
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
    const { q, role, status, className, page, pageSize } = parsed.data;
    const { skip } = parsePagination(
      new URLSearchParams({ page: String(page), pageSize: String(pageSize) })
    );

    const where: Prisma.UserWhereInput = {};
    if (role) where.role = role;
    if (status) where.status = status;
    if (className) where.className = { contains: className, mode: "insensitive" };
    if (q) {
      where.OR = [
        { name: { contains: q, mode: "insensitive" } },
        { username: { contains: q, mode: "insensitive" } },
        { email: { contains: q, mode: "insensitive" } },
      ];
    }

    const [users, total] = await db.$transaction([
      db.user.findMany({
        where,
        select: publicUserSelect,
        orderBy: { createdAt: "desc" },
        skip,
        take: pageSize,
      }),
      db.user.count({ where }),
    ]);

    return NextResponse.json({
      users,
      pagination: paginationMeta(total, page, pageSize),
    });
  } catch (error) {
    return adminErrorResponse(error);
  }
}
