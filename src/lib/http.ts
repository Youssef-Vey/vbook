import { NextResponse } from "next/server";
import { rateLimitHeaders, type RateLimitResult } from "@/lib/rate-limit";

/** Best-effort client IP for rate-limit keys (x-forwarded-for first). */
export function getClientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0]?.trim() || "unknown";
  return request.headers.get("x-real-ip")?.trim() || "unknown";
}

/** `{ error }` JSON response. */
export function errorJson(message: string, status: number, extra?: Record<string, unknown>) {
  return NextResponse.json({ error: message, ...extra }, { status });
}

/** 400 response for a Zod `safeParse` failure, matching other API routes. */
export function validationErrorResponse(issues: unknown) {
  return NextResponse.json(
    { error: "Validation failed", issues },
    { status: 400 },
  );
}

/** 429 response with the standard rate-limit headers. */
export function rateLimitedResponse(result: RateLimitResult) {
  return NextResponse.json(
    { error: "Too many requests. Please try again later." },
    { status: 429, headers: rateLimitHeaders(result) },
  );
}

/** Parse a JSON request body; returns null when the body is not valid JSON. */
export async function parseJsonBody(request: Request): Promise<unknown | null> {
  try {
    return await request.json();
  } catch {
    return null;
  }
}
