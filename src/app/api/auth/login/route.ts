import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import {
  AUTH_ERRORS,
  isLoginLocked,
  recordFailedLogin,
  signIn,
} from "@/lib/auth";
import { env } from "@/lib/env";
import { loginSchema } from "@/lib/validations/auth";
import { rateLimit } from "@/lib/rate-limit";
import {
  errorJson,
  getClientIp,
  parseJsonBody,
  rateLimitedResponse,
  validationErrorResponse,
} from "@/lib/http";

/**
 * POST /api/auth/login — Body: { email, password }.
 *
 * Single credential path: the route pre-checks account status (so PENDING /
 * SUSPENDED / BANNED get specific errors), then delegates the actual
 * sign-in to NextAuth's `signIn("credentials")` — the same `authorize()`
 * in src/lib/auth.ts that the [...nextauth] callback uses. With
 * `redirect: false`, signIn returns the redirect URL: a URL containing
 * `?error=` means the credentials were rejected.
 *
 * 200 { ok, user: { id, name, username, email, role, status } }
 * 401 invalid credentials · 403 email-not-verified / suspended / banned ·
 * 429 login-locked (5 failed logins in 15 min) / rate-limited
 */
export async function POST(request: NextRequest) {
  const ip = getClientIp(request);
  const ipLimit = rateLimit(`login:${ip}`, 10, 15 * 60 * 1000);
  if (!ipLimit.allowed) return rateLimitedResponse(ipLimit);

  const body = await parseJsonBody(request);
  if (body === null) return errorJson("Invalid JSON body", 400);
  const parsed = loginSchema.safeParse(body);
  if (!parsed.success) return validationErrorResponse(parsed.error.issues);
  const { email, password } = parsed.data;

  if (isLoginLocked(email)) {
    return errorJson(
      "Too many failed login attempts. Try again in 15 minutes.",
      429,
      { errorCode: "login-locked" },
    );
  }

  const user = await db.user.findUnique({ where: { email } });
  if (user) {
    if (user.status === "PENDING" && !user.emailVerified) {
      return errorJson(
        "Please verify your email before logging in. Check your inbox for the 6-digit code.",
        403,
        { errorCode: AUTH_ERRORS.EMAIL_NOT_VERIFIED },
      );
    }
    if (user.status === "SUSPENDED") {
      return errorJson("Your account is suspended. Contact an admin.", 403, {
        errorCode: AUTH_ERRORS.ACCOUNT_SUSPENDED,
      });
    }
    if (user.status === "BANNED") {
      return errorJson("Your account is banned. Contact an admin.", 403, {
        errorCode: AUTH_ERRORS.ACCOUNT_BANNED,
      });
    }
    if (!user.passwordHash) {
      return errorJson("Invalid email or password.", 401, {
        errorCode: AUTH_ERRORS.INVALID_CREDENTIALS,
      });
    }
  }

  const redirectUrl = await signIn("credentials", {
    email,
    password,
    redirect: false,
    redirectTo: "/home",
  });
  const url = new URL(String(redirectUrl), env.nextAuthUrl);
  if (url.searchParams.has("error")) {
    recordFailedLogin(email);
    return errorJson("Invalid email or password.", 401, {
      errorCode: AUTH_ERRORS.INVALID_CREDENTIALS,
    });
  }

  return NextResponse.json({
    ok: true,
    user: user
      ? {
          id: user.id,
          name: user.name,
          username: user.username,
          email: user.email,
          role: user.role,
          status: user.status,
        }
      : null,
  });
}
