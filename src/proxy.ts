import { NextResponse, type NextRequest } from "next/server";
import { getToken } from "next-auth/jwt";
import { env } from "@/lib/env";

/**
 * Route guard (Next.js 16: `proxy.ts`, not `middleware.ts`).
 *
 * Reads the Auth.js JWT session cookie with `getToken` — deliberately NOT
 * via `@/lib/auth` (which pulls in Prisma + argon2 and cannot run in the
 * proxy runtime). The JWT payload carries the role/status set in
 * src/lib/auth.ts callbacks.
 *
 * - Protected routes redirect to /login when unauthenticated.
 * - /login and /register redirect to /home when already authenticated.
 * - /admin requires role ADMIN or SUPER_ADMIN (others go to /home).
 * - Everything else passes through unchanged.
 */
const PROTECTED_PREFIXES = [
  "/home",
  "/profile",
  "/friends",
  "/messages",
  "/notifications",
  "/groups",
  "/search",
  "/settings",
  "/admin",
];

const AUTH_PAGES = ["/login", "/register"];

function isPath(pathname: string, prefixes: string[]): boolean {
  return prefixes.some(
    (p) => pathname === p || pathname.startsWith(`${p}/`),
  );
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const isProtected = isPath(pathname, PROTECTED_PREFIXES);
  const isAuthPage = isPath(pathname, AUTH_PAGES);
  if (!isProtected && !isAuthPage) return NextResponse.next();

  let token: { role?: string } | null = null;
  try {
    token = await getToken({
      req: request,
      secret: env.nextAuthSecret,
      secureCookie: env.nextAuthUrl.startsWith("https://"),
    });
  } catch {
    token = null;
  }

  if (isAuthPage) {
    if (token) {
      return NextResponse.redirect(new URL("/home", request.url));
    }
    return NextResponse.next();
  }

  // Protected route, no valid session.
  if (!token) {
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("next", pathname);
    return NextResponse.redirect(loginUrl);
  }

  // /admin is for admins only.
  if (isPath(pathname, ["/admin"])) {
    if (token.role !== "ADMIN" && token.role !== "SUPER_ADMIN") {
      return NextResponse.redirect(new URL("/home", request.url));
    }
  }

  return NextResponse.next();
}

export const config = {
  // Match everything except Next.js internals and static assets.
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)"],
};
