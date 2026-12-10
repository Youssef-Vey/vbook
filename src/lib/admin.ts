import { db } from "@/lib/db";
import type { AccountStatus, Prisma, Role } from "@prisma/client";
import { writeAudit, AUDIT_ACTIONS } from "@/lib/audit";
import {
  allAdminScopes,
  hasScope,
  normalizeAdminScopes,
  type AdminScope,
} from "@/lib/admin-scopes";

export type { AdminScope };
export { ADMIN_SCOPES, ADMIN_SCOPE_LABELS, ADMIN_SCOPE_SHORT_LABELS } from "@/lib/admin-scopes";

// NOTE — src/lib/auth.ts (Auth.js v5) exports `auth()` returning a session
// whose user carries `id` and `role`. This is the ONLY place that imports
// it: API routes and admin pages call getAdminSession() / requireAdmin()
// from here.
import { auth } from "@/lib/auth";

/**
 * Admin authorisation helpers + admin statistics.
 *
 * RBAC rules (enforced here, in one place):
 * - ADMIN and SUPER_ADMIN can use the admin area and admin APIs.
 * - Only SUPER_ADMIN can grant/revoke the ADMIN or SUPER_ADMIN roles.
 * - Nobody can change their own role or status, and nobody except a
 *   SUPER_ADMIN can change another SUPER_ADMIN's role/status.
 * - Hard delete (actually removing a user row) is SUPER_ADMIN-only.
 * - Granular scopes (src/lib/admin-scopes.ts): a plain ADMIN holds no
 *   powers until the owner grants them scopes; SUPER_ADMIN implicitly
 *   holds every scope. API routes and admin pages enforce the scope for
 *   the section they serve (requireScope / getAdminSessionWithScopes).
 *   Changing a ROLE is never a scope — only SUPER_ADMIN changes roles.
 *
 * Password hashes are NEVER selected anywhere in this module — see
 * `publicUserSelect`. Admins see that a password exists, never its value.
 */

export const ADMIN_ROLES: readonly Role[] = ["ADMIN", "SUPER_ADMIN"];

export type AdminRole = "ADMIN" | "SUPER_ADMIN";

/** Minimal shape of the session user we rely on (Auth.js v5 + role). */
export interface AdminSessionUser {
  id?: string | null;
  role?: string | null;
  email?: string | null;
  name?: string | null;
}

export interface AdminSession {
  user?: AdminSessionUser | null;
}

export class AdminForbiddenError extends Error {
  readonly status = 403;
  readonly reason: "unauthenticated" | "forbidden";
  constructor(reason: "unauthenticated" | "forbidden" = "forbidden") {
    super(
      reason === "unauthenticated"
        ? "Not signed in"
        : "Forbidden: admin role required"
    );
    this.name = "AdminForbiddenError";
    this.reason = reason;
  }
}

export function isAdminRole(role: string | null | undefined): role is AdminRole {
  return role === "ADMIN" || role === "SUPER_ADMIN";
}

/**
 * Pure RBAC check — takes a session object, never touches the DB or Auth.js,
 * so tests can pass mocked sessions. Returns the admin's id + role, or
 * throws AdminForbiddenError (403).
 */
export function requireAdmin(
  session: AdminSession | null | undefined
): { userId: string; role: AdminRole } {
  if (!session?.user?.id) {
    throw new AdminForbiddenError("unauthenticated");
  }
  if (!isAdminRole(session.user.role)) {
    throw new AdminForbiddenError("forbidden");
  }
  return { userId: session.user.id, role: session.user.role };
}

/** Same as requireAdmin, but SUPER_ADMIN only. */
export function requireSuperAdmin(
  session: AdminSession | null | undefined
): { userId: string; role: "SUPER_ADMIN" } {
  const admin = requireAdmin(session);
  if (admin.role !== "SUPER_ADMIN") {
    throw new AdminForbiddenError("forbidden");
  }
  return { userId: admin.userId, role: "SUPER_ADMIN" };
}

/**
 * Scope check — pure, so tests can pass mocked values. Throws
 * AdminForbiddenError when the admin does not hold `scope`.
 * SUPER_ADMIN implicitly holds every scope (see hasScope).
 */
export function requireScope(
  actor: { userId: string; role: AdminRole; scopes: readonly string[] },
  scope: AdminScope,
): { userId: string; role: AdminRole; scopes: AdminScope[] } {
  if (!hasScope(actor.role, actor.scopes, scope)) {
    throw new AdminForbiddenError("forbidden");
  }
  return {
    userId: actor.userId,
    role: actor.role,
    // Effective scopes: SUPER_ADMIN holds them all even when the stored
    // adminScopes column is empty.
    scopes:
      actor.role === "SUPER_ADMIN"
        ? allAdminScopes()
        : normalizeAdminScopes(actor.scopes),
  };
}

/**
 * Guard for role assignment. Throws AdminForbiddenError when the actor may
 * not grant `targetRole`:
 * - ADMIN / SUPER_ADMIN roles may only be granted by a SUPER_ADMIN.
 * - Any role change at all requires an admin (callers already ran
 *   requireAdmin, this is the extra elevation check).
 */
export function assertCanAssignRole(
  actorRole: AdminRole,
  targetRole: Role
): void {
  if (
    (targetRole === "ADMIN" || targetRole === "SUPER_ADMIN") &&
    actorRole !== "SUPER_ADMIN"
  ) {
    throw new AdminForbiddenError("forbidden");
  }
}

/**
 * Server-side gate for API routes and admin pages: loads the session via
 * Auth.js and enforces the admin role. Throws AdminForbiddenError.
 */
export async function getAdminSession(): Promise<{
  userId: string;
  role: AdminRole;
  session: AdminSession;
}> {
  const session = (await auth()) as AdminSession | null;
  const admin = requireAdmin(session);
  return { ...admin, session: session as AdminSession };
}

/** Like getAdminSession, but SUPER_ADMIN only. */
export async function getSuperAdminSession(): Promise<{
  userId: string;
  role: "SUPER_ADMIN";
  session: AdminSession;
}> {
  const session = (await auth()) as AdminSession | null;
  const admin = requireSuperAdmin(session);
  return { ...admin, session: session as AdminSession };
}

/**
 * Server-side gate for API routes and admin pages that need a granular
 * scope: loads the session, then the admin's stored adminScopes from the
 * database (the JWT does not carry scopes, so a grant takes effect on the
 * very next request — no re-login needed). SUPER_ADMIN gets every scope.
 * Throws AdminForbiddenError when the caller is not an admin.
 */
export async function getAdminSessionWithScopes(): Promise<{
  userId: string;
  role: AdminRole;
  scopes: AdminScope[];
  session: AdminSession;
}> {
  const session = (await auth()) as AdminSession | null;
  const admin = requireAdmin(session);
  const user = await db.user.findUnique({
    where: { id: admin.userId },
    select: { adminScopes: true },
  });
  const scopes =
    admin.role === "SUPER_ADMIN"
      ? allAdminScopes()
      : normalizeAdminScopes(user?.adminScopes ?? []);
  return { ...admin, scopes, session: session as AdminSession };
}

/**
 * Fields an admin API may return for a user. passwordHash is deliberately
 * absent — an admin NEVER sees password hashes (or their existence beyond
 * the boolean the auth system itself needs).
 */
export const publicUserSelect = {
  id: true,
  name: true,
  username: true,
  email: true,
  emailVerified: true,
  schoolId: true,
  className: true,
  department: true,
  role: true,
  status: true,
  adminScopes: true,
  bio: true,
  avatarUrl: true,
  coverUrl: true,
  privacy: true,
  createdAt: true,
  updatedAt: true,
} as const;

/** Filters shared by the admin users list and the CSV export. */
export interface AdminUserFilters {
  q?: string;
  role?: Role;
  status?: AccountStatus;
  className?: string;
}

/**
 * Build the Prisma `where` for the admin users list / export from the
 * validated query filters. `q` matches name, username or email
 * (case-insensitive, parameterised `contains` — no raw SQL). Kept in one
 * place so the table and the export can never drift apart.
 */
export function buildAdminUserWhere(
  filters: AdminUserFilters
): Prisma.UserWhereInput {
  const { q, role, status, className } = filters;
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
  return where;
}

export interface AdminStats {
  users: {
    total: number;
    verified: number;
    pending: number;
    active: number;
    suspended: number;
    banned: number;
    byRole: Record<string, number>;
    byStatus: Record<string, number>;
    signedUpLast7Days: number;
  };
  content: {
    totalPosts: number;
    totalComments: number;
    totalMessages: number;
    totalReactions: number;
    totalGroups: number;
  };
  moderation: {
    pendingReports: number;
    totalReports: number;
    reportsByStatus: Record<string, number>;
    reportsByTarget: Record<string, number>;
  };
}

/** Real counts for the admin dashboard (GET /api/admin/stats). No fake data. */
export async function getAdminStats(): Promise<AdminStats> {
  const [
    totalUsers,
    verifiedUsers,
    pendingUsers,
    activeUsers,
    suspendedUsers,
    bannedUsers,
    usersByRole,
    usersByStatus,
    signedUpLast7Days,
    totalPosts,
    totalComments,
    totalMessages,
    totalReactions,
    totalGroups,
    pendingReports,
    totalReports,
    reportsByStatus,
    reportsByTarget,
  ] = await db.$transaction([
    db.user.count(),
    db.user.count({ where: { emailVerified: { not: null } } }),
    db.user.count({ where: { status: "PENDING" } }),
    db.user.count({ where: { status: "ACTIVE" } }),
    db.user.count({ where: { status: "SUSPENDED" } }),
    db.user.count({ where: { status: "BANNED" } }),
    db.user.groupBy({ by: ["role"], orderBy: { role: "asc" }, _count: { _all: true } }),
    db.user.groupBy({ by: ["status"], orderBy: { status: "asc" }, _count: { _all: true } }),
    db.user.count({
      where: {
        createdAt: { gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) },
      },
    }),
    db.post.count(),
    db.comment.count(),
    db.message.count(),
    db.reaction.count(),
    db.group.count(),
    db.report.count({ where: { status: "PENDING" } }),
    db.report.count(),
    db.report.groupBy({ by: ["status"], orderBy: { status: "asc" }, _count: { _all: true } }),
    db.report.groupBy({ by: ["targetType"], orderBy: { targetType: "asc" }, _count: { _all: true } }),
  ]);

  // Prisma groupBy returns _count as `{ _all: number } | true | undefined`
  // depending on the selection; normalise defensively.
  const toRecord = (
    rows: Array<Record<string, unknown>>,
    key: string
  ): Record<string, number> =>
    Object.fromEntries(
      rows.map((r) => {
        const count = r._count as { _all?: number } | undefined;
        return [String(r[key]), count?._all ?? 0];
      })
    );

  return {
    users: {
      total: totalUsers,
      verified: verifiedUsers,
      pending: pendingUsers,
      active: activeUsers,
      suspended: suspendedUsers,
      banned: bannedUsers,
      byRole: toRecord(usersByRole, "role"),
      byStatus: toRecord(usersByStatus, "status"),
      signedUpLast7Days,
    },
    content: {
      totalPosts,
      totalComments,
      totalMessages,
      totalReactions,
      totalGroups,
    },
    moderation: {
      pendingReports,
      totalReports,
      reportsByStatus: toRecord(reportsByStatus, "status"),
      reportsByTarget: toRecord(reportsByTarget, "targetType"),
    },
  };
}

/** Parse ?page=&pageSize= with sane clamps. Shared by admin list routes. */
export function parsePagination(searchParams: URLSearchParams): {
  page: number;
  pageSize: number;
  skip: number;
} {
  const page = Math.max(1, Number.parseInt(searchParams.get("page") ?? "1", 10) || 1);
  const rawSize = Number.parseInt(searchParams.get("pageSize") ?? "20", 10) || 20;
  const pageSize = Math.min(100, Math.max(1, rawSize));
  return { page, pageSize, skip: (page - 1) * pageSize };
}

export function paginationMeta(
  total: number,
  page: number,
  pageSize: number
): { page: number; pageSize: number; total: number; totalPages: number } {
  return { page, pageSize, total, totalPages: Math.max(1, Math.ceil(total / pageSize)) };
}

/**
 * Shared guard for "admin X acts on user Y": nobody acts on themselves, and
 * only a SUPER_ADMIN acts on another SUPER_ADMIN. Returns the target user.
 * Throws AdminForbiddenError on a policy violation, Error("USER_NOT_FOUND")
 * when the target does not exist.
 */
export async function loadModeratableUser(
  actor: { userId: string; role: AdminRole },
  targetId: string
) {
  const target = await db.user.findUnique({
    where: { id: targetId },
    select: publicUserSelect,
  });
  if (!target) throw new Error("USER_NOT_FOUND");
  if (target.id === actor.userId) {
    throw new AdminForbiddenError("forbidden");
  }
  if (target.role === "SUPER_ADMIN" && actor.role !== "SUPER_ADMIN") {
    throw new AdminForbiddenError("forbidden");
  }
  return target;
}

export { writeAudit, AUDIT_ACTIONS };
export type { AccountStatus, Role };
