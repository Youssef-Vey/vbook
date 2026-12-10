import { NextResponse } from "next/server";
import { ZodError } from "zod";
import {
  AdminForbiddenError,
  getAdminSessionWithScopes,
  requireScope,
  type AdminRole,
} from "@/lib/admin";
import type { AdminScope } from "@/lib/admin-scopes";
import { adminRateLimit, rateLimitHeaders } from "@/lib/rate-limit";

/**
 * Shared helpers for the admin API routes (src/app/api/admin/*).
 * Not a route itself (underscore prefix).
 */

export interface AdminContext {
  userId: string;
  role: AdminRole;
  /** Effective scopes: SUPER_ADMIN always holds every scope. */
  scopes: AdminScope[];
}

/** Load + enforce the admin session. Throws AdminForbiddenError (403). */
export async function requireAdminContext(): Promise<AdminContext> {
  const { userId, role, scopes } = await getAdminSessionWithScopes();
  return { userId, role, scopes };
}

/**
 * Load + enforce the admin session AND one granular scope. Throws
 * AdminForbiddenError (403) when the admin does not hold `scope`.
 * Use this in every admin API route for the section it serves.
 */
export async function requireScopeContext(
  scope: AdminScope
): Promise<AdminContext> {
  const { userId, role, scopes } = await getAdminSessionWithScopes();
  const checked = requireScope({ userId, role, scopes }, scope);
  return checked;
}

/**
 * Per-admin rate limit for admin APIs (120 req/min, see src/lib/rate-limit).
 * Returns a 429 NextResponse when exceeded, otherwise null.
 */
export function adminRateLimitResponse(
  adminUserId: string
): NextResponse | null {
  const result = adminRateLimit(adminUserId);
  if (!result.allowed) {
    return NextResponse.json(
      { error: "Too many requests — slow down and retry shortly." },
      { status: 429, headers: rateLimitHeaders(result) }
    );
  }
  return null;
}

/** Map thrown errors to JSON responses. Never leaks stack traces. */
export function adminErrorResponse(error: unknown): NextResponse {
  if (error instanceof AdminForbiddenError) {
    const status = error.reason === "unauthenticated" ? 401 : 403;
    return NextResponse.json({ error: error.message }, { status });
  }
  if (error instanceof ZodError) {
    return NextResponse.json(
      { error: "Invalid input", issues: error.issues },
      { status: 400 }
    );
  }
  if (error instanceof Error) {
    if (error.message === "USER_NOT_FOUND") {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }
    if (error.message === "REPORT_NOT_FOUND") {
      return NextResponse.json({ error: "Report not found" }, { status: 404 });
    }
    if (error.message === "TARGET_NOT_FOUND") {
      return NextResponse.json(
        { error: "Reported content no longer exists" },
        { status: 404 }
      );
    }
  }
  console.error("[admin api]", error);
  return NextResponse.json(
    { error: "Internal server error" },
    { status: 500 }
  );
}

/** Parse a JSON request body, returning a 400 response on malformed JSON. */
export async function readJsonBody(
  req: Request
): Promise<{ data: unknown } | { response: NextResponse }> {
  try {
    return { data: await req.json() };
  } catch {
    return {
      response: NextResponse.json(
        { error: "Request body must be valid JSON" },
        { status: 400 }
      ),
    };
  }
}
