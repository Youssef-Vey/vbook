import { NextRequest, NextResponse } from "next/server";
import type { Role } from "@prisma/client";
import { db } from "@/lib/db";
import { getSessionUserId, parsePagination, publicUserSelect, unauthorized } from "@/lib/api";

/**
 * GET /api/users?q=&className=&role= — directory search for the
 * friends/search UI. Only public fields are ever returned (never
 * passwordHash, email, or status internals beyond ACTIVE filtering).
 */
export async function GET(req: NextRequest) {
  const viewerId = await getSessionUserId();
  if (!viewerId) return unauthorized();

  const params = req.nextUrl.searchParams;
  const q = (params.get("q") ?? "").trim();
  const className = (params.get("className") ?? "").trim();
  const role = (params.get("role") ?? "").trim().toUpperCase();
  const { limit } = parsePagination(params);

  const validRoles = ["STUDENT", "TEACHER", "STAFF", "ADMIN", "SUPER_ADMIN"];
  const users = await db.user.findMany({
    where: {
      status: "ACTIVE",
      ...(q
        ? {
            OR: [
              { name: { contains: q, mode: "insensitive" } },
              { username: { contains: q, mode: "insensitive" } },
            ],
          }
        : {}),
      ...(className ? { className } : {}),
      ...(role && validRoles.includes(role) ? { role: role as Role } : {}),
    },
    select: publicUserSelect,
    orderBy: { username: "asc" },
    take: limit,
  });
  return NextResponse.json({ users });
}
