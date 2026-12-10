import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import {
  assertCanAssignRole,
  loadModeratableUser,
  publicUserSelect,
} from "@/lib/admin";
import { AUDIT_ACTIONS, writeAudit } from "@/lib/audit";
import { adminUserActionSchema } from "@/lib/validations/admin";
import {
  adminErrorResponse,
  adminRateLimitResponse,
  readJsonBody,
  requireAdminContext,
} from "@/app/api/admin/_helpers";

/**
 * /api/admin/users/[id] — admin-only user moderation.
 *
 * GET    — user detail (public fields only, never passwordHash) + counts.
 * PATCH  — { action, role?, reason? } — approve / reject / suspend / ban /
 *          restore / changeRole. Every mutation writes an AuditLog row.
 * DELETE — soft-delete by default (?hard=false): status BANNED + anonymised
 *          name/email/username. ?hard=true actually deletes the row and is
 *          SUPER_ADMIN-only (cascades to the user's posts, comments, etc.
 *          per prisma/schema.prisma).
 *
 * Policy (src/lib/admin.ts): nobody moderates themselves; only a
 * SUPER_ADMIN moderates another SUPER_ADMIN; only a SUPER_ADMIN grants the
 * ADMIN or SUPER_ADMIN role.
 *
 * "Reject" note: the schema has no REJECTED status, so a rejected
 * registration is stored as BANNED with audit action USER_REJECTED and the
 * reason in the audit details. Do not treat BANNED as "was once active"
 * without reading the audit log.
 */

type Params = { params: Promise<{ id: string }> };

export async function GET(_req: Request, { params }: Params) {
  try {
    const admin = await requireAdminContext();
    const limited = adminRateLimitResponse(admin.userId);
    if (limited) return limited;
    const { id } = await params;
    const user = await db.user.findUnique({
      where: { id },
      select: {
        ...publicUserSelect,
        _count: {
          select: {
            posts: true,
            comments: true,
            reactions: true,
            sentMessages: true,
          },
        },
      },
    });
    if (!user) return NextResponse.json({ error: "User not found" }, { status: 404 });
    return NextResponse.json({ user });
  } catch (error) {
    return adminErrorResponse(error);
  }
}

export async function PATCH(req: Request, { params }: Params) {
  try {
    const admin = await requireAdminContext();
    const limited = adminRateLimitResponse(admin.userId);
    if (limited) return limited;
    const { id } = await params;

    const body = await readJsonBody(req);
    if ("response" in body) return body.response;
    const parsed = adminUserActionSchema.safeParse(body.data);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid input", issues: parsed.error.issues },
        { status: 400 }
      );
    }
    const { action, role, reason } = parsed.data;

    const target = await loadModeratableUser(admin, id);
    const details = {
      previousRole: target.role,
      previousStatus: target.status,
      ...(reason ? { reason } : {}),
    };

    let updated;
    switch (action) {
      case "approve":
        updated = await db.user.update({
          where: { id },
          data: { status: "ACTIVE" },
          select: publicUserSelect,
        });
        await writeAudit({
          actorId: admin.userId,
          action: AUDIT_ACTIONS.USER_APPROVED,
          targetType: "USER",
          targetId: id,
          details,
        });
        break;
      case "reject":
        // No REJECTED status exists: store as BANNED, audit says rejected.
        updated = await db.user.update({
          where: { id },
          data: { status: "BANNED" },
          select: publicUserSelect,
        });
        await writeAudit({
          actorId: admin.userId,
          action: AUDIT_ACTIONS.USER_REJECTED,
          targetType: "USER",
          targetId: id,
          details: { ...details, note: "Registration rejected" },
        });
        break;
      case "suspend":
        updated = await db.user.update({
          where: { id },
          data: { status: "SUSPENDED" },
          select: publicUserSelect,
        });
        await writeAudit({
          actorId: admin.userId,
          action: AUDIT_ACTIONS.USER_SUSPENDED,
          targetType: "USER",
          targetId: id,
          details,
        });
        break;
      case "ban":
        updated = await db.user.update({
          where: { id },
          data: { status: "BANNED" },
          select: publicUserSelect,
        });
        await writeAudit({
          actorId: admin.userId,
          action: AUDIT_ACTIONS.USER_BANNED,
          targetType: "USER",
          targetId: id,
          details,
        });
        break;
      case "restore":
        updated = await db.user.update({
          where: { id },
          data: { status: "ACTIVE" },
          select: publicUserSelect,
        });
        await writeAudit({
          actorId: admin.userId,
          action: AUDIT_ACTIONS.USER_RESTORED,
          targetType: "USER",
          targetId: id,
          details,
        });
        break;
      case "changeRole": {
        assertCanAssignRole(admin.role, role!);
        updated = await db.user.update({
          where: { id },
          data: { role: role! },
          select: publicUserSelect,
        });
        await writeAudit({
          actorId: admin.userId,
          action: AUDIT_ACTIONS.USER_ROLE_CHANGED,
          targetType: "USER",
          targetId: id,
          details: { ...details, newRole: role! },
        });
        break;
      }
    }
    return NextResponse.json({ user: updated });
  } catch (error) {
    return adminErrorResponse(error);
  }
}

export async function DELETE(req: Request, { params }: Params) {
  try {
    const admin = await requireAdminContext();
    const limited = adminRateLimitResponse(admin.userId);
    if (limited) return limited;
    const { id } = await params;
    const hard = new URL(req.url).searchParams.get("hard") === "true";

    const target = await loadModeratableUser(admin, id);

    if (hard) {
      // SUPER_ADMIN only — actually removes the row (cascades per schema).
      if (admin.role !== "SUPER_ADMIN") {
        return NextResponse.json(
          { error: "Hard delete requires SUPER_ADMIN" },
          { status: 403 }
        );
      }
      await db.user.delete({ where: { id } });
      await writeAudit({
        actorId: admin.userId,
        action: AUDIT_ACTIONS.USER_HARD_DELETED,
        targetType: "USER",
        targetId: id,
        details: {
          username: target.username,
          email: target.email,
          previousRole: target.role,
          previousStatus: target.status,
          note: "Row deleted; related posts/comments/messages cascade-deleted per schema.",
        },
      });
      return NextResponse.json({ deleted: true, hard: true, id });
    }

    // Soft delete (default): ban + anonymise. The row stays so audit trails
    // and reports keep a referent; the person is unidentifiable and cannot
    // sign in (BANNED). Username/email are freed for reuse.
    const anonymisedUsername = `deleted-${id.slice(0, 8)}`;
    const anonymisedEmail = `deleted-${id.slice(0, 8)}@deleted.invalid`;
    const updated = await db.user.update({
      where: { id },
      data: {
        status: "BANNED",
        name: "Deleted user",
        username: anonymisedUsername,
        email: anonymisedEmail,
        bio: null,
        avatarUrl: null,
        coverUrl: null,
        schoolId: null,
      },
      select: publicUserSelect,
    });
    await writeAudit({
      actorId: admin.userId,
      action: AUDIT_ACTIONS.USER_SOFT_DELETED,
      targetType: "USER",
      targetId: id,
      details: {
        previousUsername: target.username,
        previousRole: target.role,
        previousStatus: target.status,
        note: "Soft-deleted: banned + anonymised; row retained for audit trail.",
      },
    });
    return NextResponse.json({ user: updated, deleted: true, hard: false });
  } catch (error) {
    return adminErrorResponse(error);
  }
}
