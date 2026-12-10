import { adminRateLimit, rateLimit, rateLimitHeaders } from "@/lib/rate-limit";

/**
 * Security helpers: response headers, input sanitisation, and the shared
 * rate limiter.
 *
 * Threat model (see README "Security" for the full write-up):
 * - XSS: React escapes all rendered values by default; user HTML is never
 *   rendered with dangerouslySetInnerHTML. `sanitizeInput` is the extra
 *   belt-and-braces pass for text stored in the DB.
 * - CSRF: Auth.js v5 uses SameSite=Lax (host) cookies + an origin check on
 *   POST; admin routes additionally require an authenticated ADMIN session.
 * - SQL injection: all queries go through Prisma parameterised queries —
 *   never string-concatenated SQL. The one exception would be a future
 *   Settings raw query; keep it parameterised (Prisma.sql) too.
 * - Clickjacking / sniffing: headers below.
 */

export { rateLimit, adminRateLimit, rateLimitHeaders };

/**
 * Security headers for next.config.js (`async headers()`). This function is
 * NOT wired into next.config.js by the admin phase — next.config.js is a
 * shared file and other agents are editing concurrently. Paste the returned
 * object into next.config.js as documented in README "Security".
 *
 * CSP note: `next-auth` / Auth.js needs no extra sources; if the app later
 * embeds external media (Supabase storage hosts our own images, so no
 * img-src exception is needed). Keep 'unsafe-inline' out: Next.js inlines a
 * small bootstrap script, which is why script-src keeps 'unsafe-inline' —
 * a nonce-based CSP is the stricter follow-up once the app is stable.
 */
export function securityHeaders(): Record<string, string> {
  return {
    // No framing anywhere (admin pages included) — stops clickjacking.
    "X-Frame-Options": "DENY",
    "Content-Security-Policy":
      "default-src 'self'; " +
      "script-src 'self' 'unsafe-inline'; " +
      "style-src 'self' 'unsafe-inline'; " +
      "img-src 'self' data: blob: https:; " +
      "font-src 'self'; " +
      "connect-src 'self' https: wss:; " +
      "media-src 'self' https:; " +
      "object-src 'none'; base-uri 'self'; " +
      "form-action 'self'; frame-ancestors 'none'",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    // No powerful browser features for this app.
    "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=()",
    // Only sent over HTTPS; harmless on http://localhost.
    "Strict-Transport-Security": "max-age=63072000; includeSubDomains; preload",
    "X-DNS-Prefetch-Control": "off",
  };
}

/** Escape the five characters that can break out of an HTML context. */
export function escapeHtml(input: string): string {
  return input
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#x27;");
}

/**
 * Sanitise free-text user input (post content, comments, bios, report
 * reasons) before it is stored.
 *
 * Allowlist approach: NO HTML is allowed at all — the app renders text,
 * not markup. The function:
 * 1. strips <script>/<style>/<iframe>/<object>/<embed> blocks entirely
 *    (including their contents),
 * 2. strips every remaining tag,
 * 3. strips javascript:/data:text/html URIs and inline event handlers
 *    (on*=…) left over as bare text,
 * 4. trims and collapses excess whitespace.
 *
 * It does NOT escape on output — React already escapes rendered text. The
 * point is to keep stored text free of markup so no other consumer (email,
 * search index, API client) can be tricked into rendering it as HTML.
 * No new dependency: hand-rolled and covered by src/lib/security.test.ts.
 */
export function sanitizeInput(input: string): string {
  if (!input) return "";
  let out = input;
  // 1. Remove dangerous elements with their content (case-insensitive,
  //    tolerant of attributes and newlines).
  out = out.replace(
    /<(script|style|iframe|object|embed|form|link|meta|base|title)[^>]*>[\s\S]*?<\/\1\s*>/gi,
    ""
  );
  // Self-closing / unclosed dangerous tags.
  out = out.replace(/<(script|style|iframe|object|embed|form|link|meta|base)[^>]*\/?>/gi, "");
  // 2. Strip every remaining tag.
  out = out.replace(/<[^>]*>/g, "");
  // 3. Strip javascript:/data:text/html/vbscript: schemes and on* handlers
  //    that could survive as bare text.
  out = out.replace(/(javascript|vbscript|data)\s*:/gi, "");
  out = out.replace(/\son\w+\s*=/gi, " ");
  // 4. Normalise whitespace.
  return out.replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim();
}

/** True when the value looks like an http(s) URL an admin may store. */
export function isSafeHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:";
  } catch {
    return false;
  }
}
