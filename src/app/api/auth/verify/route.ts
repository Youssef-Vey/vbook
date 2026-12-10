import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import {
  MAX_CODE_ATTEMPTS,
  checkVerificationCode,
} from "@/lib/email";
import { verifyCodeSchema } from "@/lib/validations/auth";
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
 * POST /api/auth/verify
 * Body: { email, code } — 6 digits.
 * Checks the stored code hash, 5-minute expiry and max 5 attempts (a code
 * is invalidated after 5 wrong attempts). On success sets emailVerified
 * and flips a PENDING account to ACTIVE.
 * 200 { ok: true } · 400 invalid-code / no-code · 410 expired · 429 too-many-attempts
 */
export async function POST(request: NextRequest) {
  const body = await parseJsonBody(request);
  if (body === null) return errorJson("Invalid JSON body", 400);
  const parsed = verifyCodeSchema.safeParse(body);
  if (!parsed.success) return validationErrorResponse(parsed.error.issues);
  const { email, code } = parsed.data;

  const limit = rateLimit(
    `verify:${email}:${getClientIp(request)}`,
    10,
    15 * 60 * 1000,
  );
  if (!limit.allowed) return rateLimitedResponse(limit);

  const record = await db.emailVerificationCode.findFirst({
    where: { email, used: false },
    orderBy: { createdAt: "desc" },
  });
  if (!record) {
    return errorJson(
      "No verification code found for this email. Request a new one.",
      400,
      { errorCode: "no-code" },
    );
  }

  const check = checkVerificationCode(record, code);
  if (!check.ok) {
    if (check.error === "expired") {
      await db.emailVerificationCode.update({
        where: { id: record.id },
        data: { used: true },
      });
      return errorJson("This code has expired. Request a new one.", 410, {
        errorCode: "expired",
      });
    }
    if (check.error === "too-many-attempts") {
      await db.emailVerificationCode.update({
        where: { id: record.id },
        data: { used: true },
      });
      return errorJson(
        "Too many wrong attempts. This code is no longer valid — request a new one.",
        429,
        { errorCode: "too-many-attempts" },
      );
    }
    // invalid-code: count the attempt; invalidate at the limit.
    const attempts = record.attempts + 1;
    await db.emailVerificationCode.update({
      where: { id: record.id },
      data: {
        attempts,
        used: attempts >= MAX_CODE_ATTEMPTS,
      },
    });
    return errorJson("Incorrect code. Please try again.", 400, {
      errorCode: "invalid-code",
      attemptsRemaining: Math.max(0, MAX_CODE_ATTEMPTS - attempts),
    });
  }

  const user = await db.user.findUnique({ where: { email } });
  await db.emailVerificationCode.update({
    where: { id: record.id },
    data: { used: true },
  });
  if (user) {
    await db.user.update({
      where: { id: user.id },
      data: {
        emailVerified: new Date(),
        status: user.status === "PENDING" ? "ACTIVE" : user.status,
      },
    });
    await writeAudit({
      actorId: user.id,
      action: "AUTH_EMAIL_VERIFIED",
      targetType: "User",
      targetId: user.id,
      details: { email },
    }).catch(() => undefined);
  }

  return NextResponse.json({
    ok: true,
    message: "Email verified. You can now log in.",
  });
}
