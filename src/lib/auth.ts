/**
 * NextAuth v5 (Auth.js) configuration — JWT sessions, Credentials provider.
 *
 * - Passwords are Argon2id hashes (see `hashPassword` / `verifyPassword`).
 * - Only ACTIVE users may sign in. PENDING users wait for an admin to
 *   approve them (there is no email verification any more — accounts are
 *   approved by an admin, see README); SUSPENDED / BANNED users get a
 *   clear error.
 * - Brute-force protection: 5 failed logins in 15 minutes locks the email
 *   (in-memory; also written to the audit log so admins can see it).
 * - Session / JWT carry id, username, role and status for route guards and
 *   server components. `auth()` is the server-side session helper used by
 *   the other phases (`@/lib/api`, `@/lib/session` import it).
 */
import NextAuth, { type DefaultSession } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import type { AccountStatus, Role, User as PrismaUser } from "@prisma/client";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { loginSchema } from "@/lib/validations/auth";
import { writeAudit } from "@/lib/audit";
import {
  clearFailedLogins,
  isLoginLocked,
  recordFailedLogin,
  verifyPassword,
} from "@/lib/passwords";

/**
 * Re-exported so routes keep a single import (`@/lib/auth`) for password
 * helpers. The implementations live in src/lib/passwords.ts — auth.ts
 * imports NextAuth, which Vitest cannot load, so the testable pieces stay
 * importable on their own.
 */
export {
  MAX_FAILED_LOGINS,
  FAILED_LOGIN_WINDOW_MS,
  clearFailedLogins,
  hashPassword,
  isLoginLocked,
  recordFailedLogin,
  resetFailedLogins,
  verifyPassword,
} from "@/lib/passwords";

declare module "next-auth" {
  interface Session {
    user: {
      id: string;
      username: string;
      role: Role;
      status: AccountStatus;
    } & DefaultSession["user"];
  }
  interface User {
    username: string;
    role: Role;
    status: AccountStatus;
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    id?: string;
    username?: string;
    role?: Role;
    status?: AccountStatus;
  }
}

// ---------------------------------------------------------------------------
// Credential verification (shared by authorize() and /api/auth/login)
// ---------------------------------------------------------------------------

export const AUTH_ERRORS = {
  INVALID_CREDENTIALS: "INVALID_CREDENTIALS",
  ACCOUNT_PENDING: "ACCOUNT_PENDING",
  ACCOUNT_SUSPENDED: "ACCOUNT_SUSPENDED",
  ACCOUNT_BANNED: "ACCOUNT_BANNED",
  LOGIN_LOCKED: "LOGIN_LOCKED",
} as const;

/** Argon2id hash of a dummy password — verifies unknown users against it so
 *  a missing account costs the same time as a wrong password. */
const DUMMY_HASH =
  "$argon2id$v=19$m=65536,t=3,p=4$/EkBGXYsFCZNnKc7HB5kmQ$J24vzyweaJ3egte3uyrhMJJqGkPuqy+VcItHryTzgaE";

async function auditSafe(input: Parameters<typeof writeAudit>[0]): Promise<void> {
  try {
    await writeAudit(input);
  } catch {
    // Audit logging must never break sign-in (e.g. DB temporarily down).
  }
}

/**
 * Verify an email + password pair. Returns the user on success; throws an
 * Error whose message is one of `AUTH_ERRORS` otherwise. Failed attempts
 * are counted for brute-force protection and written to the audit log.
 */
export async function verifyCredentials(
  email: string,
  password: string,
): Promise<PrismaUser> {
  const normalized = email.trim().toLowerCase();

  if (isLoginLocked(normalized)) {
    throw new Error(AUTH_ERRORS.LOGIN_LOCKED);
  }

  const user = await db.user.findUnique({ where: { email: normalized } });

  if (!user || !user.passwordHash) {
    // Same-cost dummy verify so unknown accounts are indistinguishable by timing.
    await verifyPassword(DUMMY_HASH, password);
    recordFailedLogin(normalized);
    await auditSafe({
      actorId: user?.id ?? null,
      action: "AUTH_LOGIN_FAILED",
      targetType: "User",
      targetId: user?.id ?? null,
      details: { email: normalized, reason: "invalid-credentials" },
    });
    throw new Error(AUTH_ERRORS.INVALID_CREDENTIALS);
  }

  if (user.status === "PENDING") {
    // No email verification any more: a PENDING account is simply
    // waiting for an admin to approve it.
    throw new Error(AUTH_ERRORS.ACCOUNT_PENDING);
  }
  if (user.status === "SUSPENDED") {
    throw new Error(AUTH_ERRORS.ACCOUNT_SUSPENDED);
  }
  if (user.status === "BANNED") {
    throw new Error(AUTH_ERRORS.ACCOUNT_BANNED);
  }

  const ok = await verifyPassword(user.passwordHash, password);
  if (!ok) {
    recordFailedLogin(normalized);
    await auditSafe({
      actorId: user.id,
      action: "AUTH_LOGIN_FAILED",
      targetType: "User",
      targetId: user.id,
      details: { email: normalized, reason: "invalid-credentials" },
    });
    throw new Error(AUTH_ERRORS.INVALID_CREDENTIALS);
  }

  clearFailedLogins(normalized);
  await auditSafe({
    actorId: user.id,
    action: "AUTH_LOGIN",
    targetType: "User",
    targetId: user.id,
    details: { email: normalized },
  });
  return user;
}

// ---------------------------------------------------------------------------
// NextAuth config
// ---------------------------------------------------------------------------

export const { handlers, auth, signIn, signOut } = NextAuth({
  // NEXTAUTH_SECRET is required in production; without it Auth.js refuses
  // to issue sessions. See .env.example.
  secret: env.nextAuthSecret,
  trustHost: true,
  session: { strategy: "jwt", maxAge: 30 * 24 * 60 * 60 },
  pages: { signIn: "/login", error: "/login" },
  providers: [
    Credentials({
      name: "Credentials",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      authorize: async (credentials) => {
        const parsed = loginSchema.safeParse(credentials);
        if (!parsed.success) return null;
        try {
          const user = await verifyCredentials(
            parsed.data.email,
            parsed.data.password,
          );
          return {
            id: user.id,
            name: user.name,
            email: user.email,
            username: user.username,
            role: user.role,
            status: user.status,
          };
        } catch {
          // Auth.js surfaces this as CredentialsSignin; the login route
          // pre-checks status so it can return specific error messages.
          return null;
        }
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.id = user.id;
        token.username = user.username;
        token.role = user.role;
        token.status = user.status;
      }
      return token;
    },
    async session({ session, token }) {
      if (token.id) session.user.id = token.id;
      if (token.username) session.user.username = token.username;
      if (token.role) session.user.role = token.role;
      if (token.status) session.user.status = token.status;
      return session;
    },
  },
});
