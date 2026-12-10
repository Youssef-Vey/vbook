import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { hashPassword } from "@/lib/auth";
import { checkResetToken } from "@/lib/email";
import { resetPasswordSchema } from "@/lib/validations/auth";
import { rateLimit } from "@/lib/rate-limit";
import { writeAudit } from "@/lib/audit";
import {
  errorJson,
  getClientIp,
  parseJsonBody,
  rateLimitedResponse,
  validationErrorResponse,
} from "@/lib/http";

/**
 * POST /api/auth/reset-password — Body: { email, token, password, confirmPassword }.
 * Verifies the token hash + 1-hour expiry, hashes the new password, marks
 * the token used (and all other unused tokens for the email), and deletes
 * any database sessions for the user.
 *
 * NOTE: sessions are JWTs, so a previously issued JWT stays valid until it
 * expires (max 30 days) even after the password changes. That is the
 * standard trade-off of the JWT strategy chosen in Phase 1.
 * 200 { ok: true } · 400 invalid-token / expired
 */
export async function POST(request: NextRequest) {
  const body = await parseJsonBody(request);
  if (body === null) return errorJson("Invalid JSON body", 400);
  const parsed = resetPasswordSchema.safeParse(body);
  if (!parsed.success) return validationErrorResponse(parsed.error.issues);
  const { email, token, password } = parsed.data;

  const limit = rateLimit(
    `reset-password:${email}:${getClientIp(request)}`,
    10,
    15 * 60 * 1000,
  );
  if (!limit.allowed) return rateLimitedResponse(limit);

  const record = await db.passwordResetToken.findFirst({
    where: { email, used: false },
    orderBy: { createdAt: "desc" },
  });
  if (!record) {
    return errorJson("This reset link is invalid. Request a new one.", 400, {
      errorCode: "invalid-token",
    });
  }

  const check = checkResetToken(record, token);
  if (!check.ok) {
    if (check.error === "expired") {
      await db.passwordResetToken.update({
        where: { id: record.id },
        data: { used: true },
      });
      return errorJson("This reset link has expired. Request a new one.", 400, {
        errorCode: "expired",
      });
    }
    return errorJson("This reset link is invalid. Request a new one.", 400, {
      errorCode: "invalid-token",
    });
  }

  const user = await db.user.findUnique({ where: { email } });
  if (!user) {
    return errorJson("This reset link is invalid. Request a new one.", 400, {
      errorCode: "invalid-token",
    });
  }

  const passwordHash = await hashPassword(password);
  await db.$transaction([
    db.user.update({ where: { id: user.id }, data: { passwordHash } }),
    db.passwordResetToken.updateMany({
      where: { email, used: false },
      data: { used: true },
    }),
    db.session.deleteMany({ where: { userId: user.id } }),
  ]);
  await writeAudit({
    actorId: user.id,
    action: "AUTH_PASSWORD_RESET",
    targetType: "User",
    targetId: user.id,
    details: { email },
  }).catch(() => undefined);

  return NextResponse.json({
    ok: true,
    message: "Password updated. You can now log in with your new password.",
  });
}
