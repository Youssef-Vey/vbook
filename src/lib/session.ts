/**
 * Session helper for API routes.
 *
 * All messaging/notification routes import `auth()` through here
 * (the Auth.js v5 `auth()` helper from src/lib/auth.ts).
 */
import { auth } from "@/lib/auth";

/** Current signed-in user id, or null when there is no session. */
export async function getSessionUserId(): Promise<string | null> {
  try {
    const session = await auth();
    const id = session?.user?.id;
    return typeof id === "string" && id.length > 0 ? id : null;
  } catch {
    // auth() throws when auth.ts is missing / misconfigured: treat as
    // unauthenticated rather than crashing the route.
    return null;
  }
}

/**
 * Resolve the current user id or throw a Response the route can return.
 * Usage: `const userId = await requireUserId();` inside a try/catch that
 * returns the thrown Response, or check with getSessionUserId() directly.
 */
export async function requireUserId(): Promise<string> {
  const userId = await getSessionUserId();
  if (!userId) {
    throw new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
      headers: { "Content-Type": "application/json" },
    });
  }
  return userId;
}
