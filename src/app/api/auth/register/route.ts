import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/db";
import { hashPassword } from "@/lib/auth";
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
 * Creates a PENDING user + UserProfile. There is NO email verification
 * any more: the account simply waits for an admin to approve it (an
 * admin approves from /admin/users), and only then can the user log in.
 * 201 { ok, email, message }.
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

  await writeAudit({
    actorId: user.id,
    action: "AUTH_REGISTER",
    targetType: "User",
    targetId: user.id,
    details: { email },
  }).catch(() => undefined);

  return NextResponse.json(
    {
      ok: true,
      email,
      message:
        "Account created. Your account is waiting for admin approval — an admin will review it and you'll be able to log in once it's approved.",
    },
    { status: 201 },
  );
}
