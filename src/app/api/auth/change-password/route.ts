import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { hashPassword, verifyPassword } from "@/lib/auth";
import { getSessionUserId, unauthorized } from "@/lib/api";
import { changePasswordSchema } from "@/lib/validations/auth";
import { writeAudit } from "@/lib/audit";
import { errorJson, parseJsonBody, validationErrorResponse } from "@/lib/http";

/**
 * POST /api/auth/change-password — Body: { currentPassword, newPassword,
 * confirmPassword }. Verifies the current password, stores the Argon2id
 * hash of the new one, and deletes any database sessions for the user.
 * (JWTs issued before the change stay valid until expiry — see
 * reset-password route note.) 200 { ok } · 400 wrong current password.
 */
export async function POST(request: NextRequest) {
  const userId = await getSessionUserId();
  if (!userId) return unauthorized();

  const body = await parseJsonBody(request);
  if (body === null) return errorJson("Invalid JSON body", 400);
  const parsed = changePasswordSchema.safeParse(body);
  if (!parsed.success) return validationErrorResponse(parsed.error.issues);
  const { currentPassword, newPassword } = parsed.data;

  const user = await db.user.findUnique({ where: { id: userId } });
  if (!user || !user.passwordHash) {
    return errorJson("No local password is set for this account.", 400, {
      errorCode: "no-password",
    });
  }
  if (!(await verifyPassword(user.passwordHash, currentPassword))) {
    return errorJson("Current password is incorrect.", 400, {
      errorCode: "wrong-password",
    });
  }

  await db.$transaction([
    db.user.update({
      where: { id: userId },
      data: { passwordHash: await hashPassword(newPassword) },
    }),
    db.session.deleteMany({ where: { userId } }),
  ]);
  await writeAudit({
    actorId: userId,
    action: "AUTH_PASSWORD_CHANGED",
    targetType: "User",
    targetId: userId,
  }).catch(() => undefined);

  return NextResponse.json({
    ok: true,
    message: "Password changed.",
  });
}
