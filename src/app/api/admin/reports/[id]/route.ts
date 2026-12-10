import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { hasScope } from "@/lib/admin-scopes";
import { AUDIT_ACTIONS, writeAudit } from "@/lib/audit";
import { resolveReportSchema } from "@/lib/validations/admin";
import {
  adminErrorResponse,
  adminRateLimitResponse,
  readJsonBody,
  requireScopeContext,
} from "@/app/api/admin/_helpers";

/**
 * PATCH /api/admin/reports/[id]
 * Body: { status: REVIEWED|RESOLVED|DISMISSED, note?, removeContent?, banUser? }
 *
 * - REVIEWED: marks the report as seen, keeps it out of the PENDING queue.
 * - DISMISSED: no violation found; nothing is deleted.
 * - RESOLVED: violation confirmed. With removeContent=true the reported
 *   content is deleted (post / comment / message) or the reported user is
 *   banned (targetType USER). With banUser=true (USER targets only) the user
 *   is banned without deleting anything.
 * - The moderation decision is kept twice: Report.status/resolvedBy/
 *   resolvedAt, AND an AuditLog row (CONTENT_REMOVED / REPORT_RESOLVED /
 *   REPORT_DISMISSED) with the target, the note and what was removed — so
 *   the record survives even if the reported content is deleted.
 *
 * Deleting a post cascades to its comments/reactions/media per schema.
 * Deleting a message is a hard delete (Message has no soft-delete flag for
 * moderation; deletedAt is the sender's own delete). Removing content for a
 * USER target bans the user instead of deleting them — use the users API
 * for an actual delete.
 */

type Params = { params: Promise<{ id: string }> };

export async function PATCH(req: Request, { params }: Params) {
  try {
    const admin = await requireScopeContext("reports.manage");
    const limited = adminRateLimitResponse(admin.userId);
    if (limited) return limited;
    const { id } = await params;

    const body = await readJsonBody(req);
    if ("response" in body) return body.response;
    const parsed = resolveReportSchema.safeParse(body.data);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid input", issues: parsed.error.issues },
        { status: 400 }
      );
    }
    const { status, note, removeContent, banUser } = parsed.data;

    // Destructive parts of a resolution need their own scope — an admin
    // who may review reports can still resolve/dismiss them without
    // removing anything, but cannot delete content or ban the user.
    if (removeContent && !hasScope(admin.role, admin.scopes, "content.moderate")) {
      return NextResponse.json(
        { error: "Removing reported content needs the content.moderate permission" },
        { status: 403 }
      );
    }
    if (banUser && !hasScope(admin.role, admin.scopes, "users.moderate")) {
      return NextResponse.json(
        { error: "Banning a user needs the users.moderate permission" },
        { status: 403 }
      );
    }

    const report = await db.report.findUnique({ where: { id } });
    if (!report) throw new Error("REPORT_NOT_FOUND");

    let removed: string | null = null;

    if (status === "RESOLVED" && removeContent) {
      switch (report.targetType) {
        case "POST": {
          const post = await db.post.findUnique({ where: { id: report.targetId } });
          if (!post) throw new Error("TARGET_NOT_FOUND");
          await db.post.delete({ where: { id: report.targetId } });
          removed = "POST";
          break;
        }
        case "COMMENT": {
          const comment = await db.comment.findUnique({ where: { id: report.targetId } });
          if (!comment) throw new Error("TARGET_NOT_FOUND");
          await db.comment.delete({ where: { id: report.targetId } });
          removed = "COMMENT";
          break;
        }
        case "MESSAGE": {
          const message = await db.message.findUnique({ where: { id: report.targetId } });
          if (!message) throw new Error("TARGET_NOT_FOUND");
          await db.message.delete({ where: { id: report.targetId } });
          removed = "MESSAGE";
          break;
        }
        case "USER": {
          // Never delete the user from a report action — ban them.
          if (report.targetId === admin.userId) {
            return NextResponse.json(
              { error: "You cannot ban yourself from a report" },
              { status: 403 }
            );
          }
          const user = await db.user.findUnique({ where: { id: report.targetId } });
          if (!user) throw new Error("TARGET_NOT_FOUND");
          await db.user.update({
            where: { id: report.targetId },
            data: { status: "BANNED" },
          });
          removed = "USER_BANNED";
          break;
        }
      }
    }

    if (status === "RESOLVED" && banUser && report.targetType === "USER") {
      if (report.targetId === admin.userId) {
        return NextResponse.json(
          { error: "You cannot ban yourself from a report" },
          { status: 403 }
        );
      }
      const user = await db.user.findUnique({ where: { id: report.targetId } });
      if (!user) throw new Error("TARGET_NOT_FOUND");
      await db.user.update({
        where: { id: report.targetId },
        data: { status: "BANNED" },
      });
      removed = removed ?? "USER_BANNED";
    }

    const updated = await db.report.update({
      where: { id },
      data: {
        status,
        resolvedById: admin.userId,
        resolvedAt: new Date(),
      },
      include: {
        reporter: { select: { id: true, name: true, username: true } },
        resolvedBy: { select: { id: true, name: true, username: true } },
      },
    });

    const details = {
      previousStatus: report.status,
      targetType: report.targetType,
      targetId: report.targetId,
      ...(note ? { note } : {}),
      ...(removed ? { removed } : {}),
    };

    if (removed) {
      await writeAudit({
        actorId: admin.userId,
        action: AUDIT_ACTIONS.CONTENT_REMOVED,
        targetType: report.targetType,
        targetId: report.targetId,
        details: { ...details, reportId: id },
      });
    }
    await writeAudit({
      actorId: admin.userId,
      action:
        status === "RESOLVED"
          ? AUDIT_ACTIONS.REPORT_RESOLVED
          : status === "DISMISSED"
            ? AUDIT_ACTIONS.REPORT_DISMISSED
            : AUDIT_ACTIONS.REPORT_REVIEWED,
      targetType: "REPORT",
      targetId: id,
      details,
    });

    return NextResponse.json({ report: updated, removed });
  } catch (error) {
    return adminErrorResponse(error);
  }
}
