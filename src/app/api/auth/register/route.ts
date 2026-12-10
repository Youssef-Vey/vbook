import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/db";
import { hashPassword } from "@/lib/auth";
import {
  VERIFICATION_CODE_TTL_MS,
  generateVerificationCode,
  hashSecret,
  sendVerificationCode,
} from "@/lib/email";
import { registerSchema } from "@/lib/validations/auth";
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
 * POST /api/auth/register
 * Body: { name, username, email, password, confirmPassword,
 *         schoolId?, className?, department?, role? }
 * Creates a PENDING user + UserProfile, stores ONLY the hash of a random
 * 6-digit code (5-minute expiry), and emails the code.
 * 201 { ok, email, emailSent } — the code itself is never returned.
 * 409 { error: "email-exists" | "username-exists" } on duplicates.
 */
export async function POST(request: NextRequest) {
  const ip = getClientIp(request);
  const limit = rateLimit(`register:${ip}`, 5, 15 * 60 * 1000);
  if (!limit.allowed) return rateLimitedResponse(limit);

  const body = await parseJsonBody(request);
  if (body === null) return errorJson("Invalid JSON body", 400);
  const parsed = registerSchema.safeParse(body);
  if (!parsed.success) return validationErrorResponse(parsed.error.issues);
  const { name, username, email, password, schoolId, className, department, role } =
    parsed.data;

  const existing = await db.user.findFirst({
    where: { OR: [{ email }, { username }] },
    select: { email: true, username: true },
  });
  if (existing) {
    if (existing.email === email) {
      return errorJson("An account with this email already exists", 409, {
        errorCode: "email-exists",
      });
    }
    return errorJson("This username is already taken", 409, {
      errorCode: "username-exists",
    });
  }

  const passwordHash = await hashPassword(password);
  const code = generateVerificationCode();

  const user = await db.$transaction(async (tx) => {
    const created = await tx.user.create({
      data: {
        name,
        username,
        email,
        passwordHash,
        schoolId: schoolId ?? null,
        className: className ?? null,
        department: department ?? null,
        role,
        status: "PENDING",
      },
    });
    await tx.userProfile.create({
      data: {
        userId: created.id,
        bio: null,
        avatarUrl: null,
        coverUrl: null,
        className: className ?? null,
        department: department ?? null,
        schoolId: schoolId ?? null,
      },
    });
    return created;
  });

  // Invalidate any previous unused codes, then store only the new code's hash.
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
  await writeAudit({
    actorId: user.id,
    action: "AUTH_REGISTER",
    targetType: "User",
    targetId: user.id,
    details: { email, emailSent: sent.ok },
  }).catch(() => undefined);

  return NextResponse.json(
    {
      ok: true,
      email,
      emailSent: sent.ok,
      message: sent.ok
        ? "Account created. Enter the 6-digit code sent to your email to verify it."
        : "Account created, but the verification email could not be sent (email is not configured). Ask an admin to verify your account.",
    },
    { status: 201 },
  );
}
