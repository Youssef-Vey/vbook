import { NextResponse } from "next/server";
import { getAdminStats } from "@/lib/admin";
import {
  adminErrorResponse,
  adminRateLimitResponse,
  requireAdminContext,
} from "@/app/api/admin/_helpers";

/**
 * GET /api/admin/stats — real platform counts for the admin dashboard.
 * Admin-only (401 unauthenticated, 403 non-admin). Read-only, no audit row.
 *
 * Response: { users: {...}, content: {...}, moderation: {...} }
 * See AdminStats in src/lib/admin.ts.
 */
export async function GET() {
  try {
    const admin = await requireAdminContext();
    const limited = adminRateLimitResponse(admin.userId);
    if (limited) return limited;
    const stats = await getAdminStats();
    return NextResponse.json(stats);
  } catch (error) {
    return adminErrorResponse(error);
  }
}
