/**
 * Typed, validated access to environment variables.
 *
 * Rules:
 * - Never read `process.env.*` directly in app code — use `env` from here.
 * - Never log secrets, and never put a secret in a client component.
 * - `NEXT_PUBLIC_*` vars are the only ones exposed to the browser.
 * - Values are placeholders until real keys are provided (see .env.example).
 * - `requireEnv` throws at runtime (not build time) when a secret is missing,
 *   so `next build` still works without keys configured.
 */

function readEnv(key: string): string | undefined {
  const value = process.env[key];
  return value && value.length > 0 ? value : undefined;
}

/** Throw a clear error when a required server secret is missing. */
export function requireEnv(key: string): string {
  const value = readEnv(key);
  if (!value) {
    throw new Error(
      `Missing required environment variable: ${key}. See .env.example for setup.`
    );
  }
  return value;
}

export const env = {
  nodeEnv: process.env.NODE_ENV ?? "development",
  databaseUrl: readEnv("DATABASE_URL"),
  nextAuthSecret: readEnv("NEXTAUTH_SECRET"),
  nextAuthUrl: readEnv("NEXTAUTH_URL") ?? "http://localhost:3000",
  resendApiKey: readEnv("RESEND_API_KEY"),
  /** Address verification / reset emails are sent from. */
  emailFrom: readEnv("EMAIL_FROM") ?? "VeeBook <onboarding@resend.dev>",
  // --- SMTP fallback (used only when RESEND_API_KEY is unset) --------------
  // See src/lib/email.ts. No SMTP client library is installed (package.json
  // is frozen for this phase), so the fallback is a small built-in client
  // over net/tls supporting STARTTLS (port 587) and implicit TLS (465).
  smtpHost: readEnv("SMTP_HOST"),
  smtpPort: readEnv("SMTP_PORT") ? Number(readEnv("SMTP_PORT")) : 587,
  smtpSecure: readEnv("SMTP_SECURE") === "true",
  smtpUser: readEnv("SMTP_USER"),
  smtpPass: readEnv("SMTP_PASS"),
  supabaseUrl: readEnv("SUPABASE_URL"),
  supabaseAnonKey: readEnv("SUPABASE_ANON_KEY"),
  /** Server-only. Never import this into a client component. */
  supabaseServiceRoleKey: readEnv("SUPABASE_SERVICE_ROLE_KEY"),
  /** Public display name shown in the admin settings UI (default "VeeBook"). */
  schoolName: readEnv("NEXT_PUBLIC_SCHOOL_NAME"),
  /**
   * Comma-separated email domains allowed to register, e.g.
   * "school.edu,student.school.edu". Empty/unset = any domain may register
   * (still gated by the verification/approval flags). Read by the admin
   * settings route; see README "System settings" — persistent settings need
   * a Settings model, this env value is only the default.
   */
  allowedEmailDomains: readEnv("ALLOWED_EMAIL_DOMAINS")
    ?.split(",")
    .map((d) => d.trim().toLowerCase())
    .filter(Boolean),
} as const;

export type Env = typeof env;
