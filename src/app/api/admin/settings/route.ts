import { NextResponse } from "next/server";
import { env } from "@/lib/env";
import {
  defaultSystemSettings,
  systemSettingsSchema,
} from "@/lib/validations/admin";
import {
  adminErrorResponse,
  adminRateLimitResponse,
  readJsonBody,
  requireScopeContext,
} from "@/app/api/admin/_helpers";

/**
 * GET /api/admin/settings — system settings (admin-only).
 * PUT /api/admin/settings — NOT YET PERSISTED (see below).
 *
 * ⚠️ PERSISTENCE LIMITATION — READ THIS BEFORE USING THE SETTINGS UI.
 * There is no Settings model in prisma/schema.prisma, and this phase may
 * not edit the schema. So there is nowhere in the database to store these
 * values. GET therefore returns ENV-DRIVEN DEFAULTS (NEXT_PUBLIC_SCHOOL_NAME
 * and ALLOWED_EMAIL_DOMAINS from .env, plus the built-in defaults for the
 * registration/verification flags) and marks the payload
 * `persistent: false, source: "environment"`.
 *
 * PUT validates the body against systemSettingsSchema (so the UI and the
 * future persistence layer already agree on the shape) and then answers
 * 501 SETTINGS_NOT_PERSISTED with the exact model/migration to add. It
 * deliberately does NOT write to a JSON file, the AuditLog, or process
 * memory — those would silently pretend to persist. The settings page saves
 * the values to the admin's own browser localStorage as a demo override and
 * says so in the UI.
 *
 * To make settings persistent, add the model in README "System settings"
 * (exact Prisma model + SQL migration included there) and change PUT to
 * upsert the singleton row.
 */

export async function GET() {
  try {
    const admin = await requireScopeContext("settings.manage");
    const limited = adminRateLimitResponse(admin.userId);
    if (limited) return limited;

    const settings = defaultSystemSettings({
      schoolName: env.schoolName,
      allowedEmailDomains: env.allowedEmailDomains,
    });
    return NextResponse.json({
      settings,
      persistent: false,
      source: "environment",
      notice:
        "Settings are read from environment variables and are NOT persisted in the database yet — a Settings model/migration is required (see README, 'System settings').",
    });
  } catch (error) {
    return adminErrorResponse(error);
  }
}

export async function PUT(req: Request) {
  try {
    const admin = await requireScopeContext("settings.manage");
    const limited = adminRateLimitResponse(admin.userId);
    if (limited) return limited;

    const body = await readJsonBody(req);
    if ("response" in body) return body.response;
    const parsed = systemSettingsSchema.safeParse(body.data);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid input", issues: parsed.error.issues },
        { status: 400 }
      );
    }

    // Validated, but there is no table to write to. 501, not a fake 200.
    return NextResponse.json(
      {
        error:
          "System settings cannot be persisted yet: no Settings model exists in the schema.",
        code: "SETTINGS_NOT_PERSISTED",
        validatedSettings: parsed.data,
        fix: "Add the SystemSetting model from README 'System settings' (Prisma model + SQL migration), run the migration, then change this PUT to upsert the singleton row.",
      },
      { status: 501 }
    );
  } catch (error) {
    return adminErrorResponse(error);
  }
}
