import { z } from "zod";
import { ADMIN_SCOPES } from "@/lib/admin-scopes";

/**
 * Admin Zod schemas (src/lib/validations/admin.ts).
 *
 * Used by every admin API route to validate request bodies before any DB
 * write. A failed parse returns 400 with the Zod issues — never a 500.
 */

export const roleSchema = z.enum([
  "SUPER_ADMIN",
  "ADMIN",
  "TEACHER",
  "STUDENT",
  "STAFF",
]);

export const accountStatusSchema = z.enum([
  "PENDING",
  "ACTIVE",
  "SUSPENDED",
  "BANNED",
]);

export const reportStatusSchema = z.enum([
  "PENDING",
  "REVIEWED",
  "RESOLVED",
  "DISMISSED",
]);

export const reportTargetTypeSchema = z.enum([
  "POST",
  "COMMENT",
  "USER",
  "MESSAGE",
]);

/** Change a user's role. Granting ADMIN/SUPER_ADMIN is SUPER_ADMIN-only —
 *  that elevation check lives in src/lib/admin.ts (assertCanAssignRole),
 *  not in the schema: the schema validates the value, the route checks the
 *  actor. */
export const changeRoleSchema = z.object({
  role: roleSchema,
});

/** Change a user's account status (approve / suspend / ban / restore). */
export const changeStatusSchema = z.object({
  status: accountStatusSchema,
  reason: z.string().trim().max(500).optional(),
});

/**
 * PATCH /api/admin/users/[id] body. One action per request; `reason` is
 * stored in the AuditLog details. `changeRole` additionally requires `role`.
 * `adminScopes` is only accepted with `changeRole`: the owner grants an
 * ADMIN their permissions together with the role (see the route — only
 * SUPER_ADMIN may set scopes, and only when the resulting role is ADMIN).
 */
export const adminUserActionSchema = z
  .object({
    action: z.enum([
      "approve",
      "reject",
      "suspend",
      "ban",
      "restore",
      "changeRole",
    ]),
    role: roleSchema.optional(),
    adminScopes: z.array(z.enum(ADMIN_SCOPES)).optional(),
    reason: z.string().trim().max(500).optional(),
  })
  .refine((v) => v.action !== "changeRole" || v.role !== undefined, {
    message: "role is required when action is changeRole",
    path: ["role"],
  })
  .refine((v) => v.adminScopes === undefined || v.action === "changeRole", {
    message: "adminScopes can only be set together with action changeRole",
    path: ["adminScopes"],
  });

export type AdminUserAction = z.infer<typeof adminUserActionSchema>;

/**
 * PATCH /api/admin/reports/[id] body.
 * - status RESOLVED/DISMISSED/REVIEWED moves the report out of the queue.
 * - removeContent (only meaningful with RESOLVED) deletes the reported
 *   post / comment / message, or bans the reported user.
 * - banUser (only meaningful for targetType USER + RESOLVED) bans the user
 *   without deleting anything.
 */
export const resolveReportSchema = z
  .object({
    status: z.enum(["REVIEWED", "RESOLVED", "DISMISSED"]),
    note: z.string().trim().max(1000).optional(),
    removeContent: z.boolean().optional().default(false),
    banUser: z.boolean().optional().default(false),
  })
  .refine((v) => !v.banUser || v.status === "RESOLVED", {
    message: "banUser is only allowed when resolving a report",
    path: ["banUser"],
  });

export type ResolveReportInput = z.infer<typeof resolveReportSchema>;

/** Query filters for GET /api/admin/users. */
export const adminUserQuerySchema = z.object({
  q: z.string().trim().max(100).optional(),
  role: roleSchema.optional(),
  status: accountStatusSchema.optional(),
  className: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().min(1).optional().default(1),
  pageSize: z.coerce.number().int().min(1).max(100).optional().default(20),
});

/** Query filters for GET /api/admin/reports. */
export const adminReportQuerySchema = z.object({
  status: reportStatusSchema.optional(),
  targetType: reportTargetTypeSchema.optional(),
  page: z.coerce.number().int().min(1).optional().default(1),
  pageSize: z.coerce.number().int().min(1).max(100).optional().default(20),
});

// ---------------------------------------------------------------------------
// System settings
// ---------------------------------------------------------------------------
// There is NO Settings model in prisma/schema.prisma, so these settings
// cannot be persisted in the database yet. The GET route returns env-driven
// defaults and the PUT route validates then answers 501 (see
// src/app/api/admin/settings/route.ts + README "System settings" section
// for the exact model/migration to add). The schema below is the contract
// that migration must satisfy — it is validated here so the UI and the
// future persistence layer already agree on the shape.

const domainSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(
    /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/,
    "must be a bare domain like school.edu"
  );

const hexColorSchema = z
  .string()
  .regex(/^#[0-9a-fA-F]{6}$/, "must be a hex colour like #4f46e5");

export const systemSettingsSchema = z.object({
  /** Public display name of the school / instance. */
  schoolName: z.string().trim().min(1).max(100),
  /**
   * Email domains allowed to register. Empty array = any domain may
   * register (registration is still gated by the flags below).
   */
  allowedEmailDomains: z.array(domainSchema).max(50),
  /** Whether the registration form accepts new sign-ups at all. */
  registrationOpen: z.boolean(),
  /**
   * Whether new accounts must verify their email before they can sign in.
   * Email verification was removed — accounts now wait for admin approval
   * instead — so this stays false. The field is kept so the settings
   * contract (and the admin settings UI) does not break.
   */
  requireEmailVerification: z.boolean(),
  /** New accounts start PENDING and need an admin to approve them. */
  requireAdminApproval: z.boolean(),
  /** Teachers may self-register (otherwise only admins create them). */
  allowTeacherRegistration: z.boolean(),
  branding: z.object({
    primaryColor: hexColorSchema.optional(),
    // z.string().url() alone accepts javascript: URLs — restrict to http(s).
    logoUrl: z
      .string()
      .trim()
      .url()
      .max(500)
      .refine((v) => v.startsWith("http://") || v.startsWith("https://"), {
        message: "must be an http(s) URL",
      })
      .optional()
      .or(z.literal("")),
  }),
});

export type SystemSettings = z.infer<typeof systemSettingsSchema>;

/** Env-driven defaults for the settings above (see src/lib/env.ts). */
export function defaultSystemSettings(env: {
  schoolName?: string;
  allowedEmailDomains?: string[];
}): SystemSettings {
  return {
    schoolName: env.schoolName ?? "VeeBook",
    allowedEmailDomains: env.allowedEmailDomains ?? [],
    registrationOpen: true,
    // Email verification was removed: new accounts wait for admin approval.
    requireEmailVerification: false,
    requireAdminApproval: true,
    allowTeacherRegistration: true,
    branding: {},
  };
}
