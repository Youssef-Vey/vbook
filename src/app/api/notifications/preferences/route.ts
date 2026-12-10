import { NextResponse } from "next/server";
import { getSessionUserId } from "@/lib/session";
import {
  DEFAULT_NOTIFICATION_PREFERENCES,
  notificationPreferencesSchema,
} from "@/lib/validations/notifications";

/**
 * GET /api/notifications/preferences — returns the default preferences.
 * PUT /api/notifications/preferences — validates the submitted toggles
 * and echoes them back.
 *
 * LIMITATION (by design, this phase): preferences are NOT persisted
 * server-side. `prisma/schema.prisma` has no NotificationPreference model
 * and no preferences column on User, and the schema is frozen, so there
 * is nowhere to store them. The toggles are stored in the browser
 * (localStorage) by the notifications page, and the server only honours
 * preferences when a caller passes them to `createNotification`. The
 * response says so explicitly (`persisted: false`) so no client mistakes
 * this endpoint for durable storage.
 */
export async function GET() {
  const userId = await getSessionUserId();
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  return NextResponse.json({
    preferences: DEFAULT_NOTIFICATION_PREFERENCES,
    persisted: false,
    note: "Notification preferences are stored in the browser (localStorage) in this phase — the database schema has no preferences field. See src/lib/validations/notifications.ts.",
  });
}

export async function PUT(req: Request) {
  const userId = await getSessionUserId();
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const body: unknown = await req.json().catch(() => null);
  const parsed = notificationPreferencesSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid input", details: parsed.error.flatten() },
      { status: 400 }
    );
  }
  return NextResponse.json({
    preferences: parsed.data,
    persisted: false,
    note: "Preferences validated but not stored server-side — save them in the browser (localStorage). See src/lib/validations/notifications.ts.",
  });
}
