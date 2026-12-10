/**
 * Granular admin permissions ("admin with limits the owner chooses").
 *
 * A plain ADMIN has no powers at all until the owner (SUPER_ADMIN) grants
 * them scopes. SUPER_ADMIN implicitly has every scope and can never lose
 * them. Changing a user's ROLE is NOT a scope — only SUPER_ADMIN may
 * grant/revoke the ADMIN or SUPER_ADMIN role (see assertCanAssignRole in
 * src/lib/admin.ts), and that rule is unchanged by scopes.
 *
 * This module has no imports on purpose: it is used by src/lib/admin.ts,
 * src/lib/validations/admin.ts and client components, and must never pull
 * in NextAuth or the database (which Vitest cannot load).
 */

export const ADMIN_SCOPES = [
  "users.view",
  "users.approve",
  "users.moderate",
  "reports.manage",
  "content.moderate",
  "audit.view",
  "settings.manage",
] as const;

export type AdminScope = (typeof ADMIN_SCOPES)[number];

/** Plain-English labels shown in the owner's permission checkboxes. */
export const ADMIN_SCOPE_LABELS: Record<AdminScope, string> = {
  "users.view": "View users list",
  "users.approve": "Approve new accounts",
  "users.moderate": "Suspend / ban users",
  "reports.manage": "Manage reports",
  "content.moderate": "Remove reported content",
  "audit.view": "View audit log",
  "settings.manage": "Manage settings",
};

/** Short labels shown under an admin's name in the users table. */
export const ADMIN_SCOPE_SHORT_LABELS: Record<AdminScope, string> = {
  "users.view": "View users",
  "users.approve": "Approve accounts",
  "users.moderate": "Suspend / ban",
  "reports.manage": "Reports",
  "content.moderate": "Remove content",
  "audit.view": "Audit log",
  "settings.manage": "Settings",
};

export function isAdminScope(value: unknown): value is AdminScope {
  return (
    typeof value === "string" &&
    (ADMIN_SCOPES as readonly string[]).includes(value)
  );
}

/** Keep only known scopes, de-duplicated, in canonical order. */
export function normalizeAdminScopes(values: unknown): AdminScope[] {
  if (!Array.isArray(values)) return [];
  const found = new Set<AdminScope>();
  for (const v of values) {
    if (isAdminScope(v)) found.add(v);
  }
  return ADMIN_SCOPES.filter((s) => found.has(s));
}

/**
 * Does this admin hold `scope`? SUPER_ADMIN implicitly holds every scope.
 * `scopes` is the admin's stored `adminScopes` (empty for a plain ADMIN
 * with nothing granted yet).
 */
export function hasScope(
  role: string | null | undefined,
  scopes: readonly string[] | null | undefined,
  scope: AdminScope,
): boolean {
  if (role === "SUPER_ADMIN") return true;
  if (role !== "ADMIN") return false;
  return (scopes ?? []).includes(scope);
}

/** Every scope — the effective set for a SUPER_ADMIN. */
export function allAdminScopes(): AdminScope[] {
  return [...ADMIN_SCOPES];
}
