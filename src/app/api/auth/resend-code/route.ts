import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import {
  VERIFICATION_CODE_TTL_MS,
  generateVerificationCode,
  hashSecret,
  sendVerificationCode,
} from "@/lib/email";
import { resendCodeSchema } from "@/lib/validations/auth";
import { rateLimit } from "@/lib/rate-limit";
import {
  errorJson,
  getClientIp,
  parseJsonBody,
  rateLimitedResponse,
  validationErrorResponse,
} from "@/lib/http";

/**
 * POST /api/auth/resend-code — Body: { email }.
 * Invalidates previous unused codes and emails a fresh 6-digit code
 * (5-minute expiry). Rate-limited to 5/hour per email.
 * 200 { ok, emailSent } — unknown emails get the same generic ok so
 * account existence is not leaked; already-verified accounts are told so.
 */
export async function POST(request: NextRequest) {
  const body = await parseJsonBody(request);
  if (body === null) return errorJson("Invalid JSON body", 400);
  const parsed = resendCodeSchema.safeParse(body);
  if (!parsed.success) return validationErrorResponse(parsed.error.issues);
  const { email } = parsed.data;

  const limit = rateLimit(
    `resend-code:${email}:${getClientIp(request)}`,
    5,
    60 * 60 * 1000,
  );
  if (!limit.allowed) return rateLimitedResponse(limit);

  const user = await db.user.findUnique({ where: { email } });
  if (!user) {
    return NextResponse.json({
      ok: true,
      message: "If an account exists for this email, a new code has been sent.",
    });
  }
  if (user.emailVerified) {
    return NextResponse.json({
      ok: true,
      alreadyVerified: true,
      message: "This email is already verified. You can log in.",
    });
  }

  const code = generateVerificationCode();
  await db.emailVerificationCode.updateMany({
    where: { email, used: false },
    data: { used: true },
  });
  await db.emailVerificationCode.create({
    data: {
      email,
      codeHash: hashSecret(code),
      expiresAt: new Date(Date.now() + VERIFICATION_CODE_TTL_MS),
    },
  });

  const sent = await sendVerificationCode(email, code);
  return NextResponse.json({
    ok: true,
    emailSent: sent.ok,
    message: sent.ok
      ? "A new verification code has been sent to your email."
      : "The verification email could not be sent (email is not configured). Ask an admin for help.",
  });
}
