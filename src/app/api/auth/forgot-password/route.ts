import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import {
  RESET_TOKEN_TTL_MS,
  generateResetToken,
  hashSecret,
  sendPasswordReset,
} from "@/lib/email";
import { forgotPasswordSchema } from "@/lib/validations/auth";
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
 * POST /api/auth/forgot-password — Body: { email }.
 * Always returns 200 with the same message, whether or not an account
 * exists for the email (never leaks account existence). When an account
 * exists, stores ONLY the hash of a random reset token (1-hour expiry)
 * and emails a reset link.
 */
export async function POST(request: NextRequest) {
  const body = await parseJsonBody(request);
  if (body === null) return errorJson("Invalid JSON body", 400);
  const parsed = forgotPasswordSchema.safeParse(body);
  if (!parsed.success) return validationErrorResponse(parsed.error.issues);
  const { email } = parsed.data;

  const limit = rateLimit(
    `forgot-password:${email}:${getClientIp(request)}`,
    5,
    60 * 60 * 1000,
  );
  if (!limit.allowed) return rateLimitedResponse(limit);

  const generic = {
    ok: true,
    message:
      "If an account exists for this email, a password-reset link has been sent.",
  };

  const user = await db.user.findUnique({ where: { email } });
  if (!user || !user.passwordHash) {
    // No local-password account: same response, no token, no leak.
    return NextResponse.json(generic);
  }

  const token = generateResetToken();
  await db.passwordResetToken.updateMany({
    where: { email, used: false },
    data: { used: true },
  });
  await db.passwordResetToken.create({
    data: {
      email,
      tokenHash: hashSecret(token),
      expiresAt: new Date(Date.now() + RESET_TOKEN_TTL_MS),
    },
  });

  const resetLink = `${env.nextAuthUrl}/reset-password?token=${token}&email=${encodeURIComponent(email)}`;
  await sendPasswordReset(email, resetLink);
  await writeAudit({
    actorId: user.id,
    action: "AUTH_PASSWORD_RESET_REQUESTED",
    targetType: "User",
    targetId: user.id,
    details: { email },
  }).catch(() => undefined);

  return NextResponse.json(generic);
}
