import { db } from "@/lib/db";
import type { Prisma } from "@prisma/client";

/**
 * Audit logging — every admin mutation writes a row here.
 *
 * The AuditLog model (prisma/schema.prisma) is append-only by convention:
 * nothing in this codebase ever updates or deletes an audit row. Admins can
 * read the log at /admin/audit and via GET /api/admin/audit-logs.
 */

/** Canonical action names. Use these — never free-form strings. */
export const AUDIT_ACTIONS = {
  USER_APPROVED: "USER_APPROVED",
  USER_REJECTED: "USER_REJECTED",
  USER_SUSPENDED: "USER_SUSPENDED",
  USER_BANNED: "USER_BANNED",
  USER_RESTORED: "USER_RESTORED",
  USER_ROLE_CHANGED: "USER_ROLE_CHANGED",
  USER_SCOPES_CHANGED: "USER_SCOPES_CHANGED",
  USER_SOFT_DELETED: "USER_SOFT_DELETED",
  USER_HARD_DELETED: "USER_HARD_DELETED",
  REPORT_RESOLVED: "REPORT_RESOLVED",
  REPORT_DISMISSED: "REPORT_DISMISSED",
  REPORT_REVIEWED: "REPORT_REVIEWED",
  CONTENT_REMOVED: "CONTENT_REMOVED",
  SETTINGS_VIEWED: "SETTINGS_VIEWED",
  // Reserved for the future persistent-settings PUT (see README
  // "System settings"): log every settings change with this action.
  SETTINGS_UPDATED: "SETTINGS_UPDATED",
} as const;

export type AuditAction =
  (typeof AUDIT_ACTIONS)[keyof typeof AUDIT_ACTIONS];

export interface WriteAuditInput {
  /** Id of the admin performing the action. Null only for system actions. */
  actorId?: string | null;
  action: string;
  targetType?: string | null;
  targetId?: string | null;
  /** JSON-serialisable detail payload (reason, previous value, note, …). */
  details?: Prisma.InputJsonValue | null;
}

/**
 * Append one row to the audit log. Never throws for a missing actor: a null
 * actorId is allowed by the schema (system-initiated actions).
 */
export async function writeAudit({
  actorId,
  action,
  targetType,
  targetId,
  details,
}: WriteAuditInput) {
  return db.auditLog.create({
    data: {
      actorId: actorId ?? null,
      action,
      targetType: targetType ?? null,
      targetId: targetId ?? null,
      details: details ?? undefined,
    },
  });
}
