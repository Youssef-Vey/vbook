import { NextResponse } from "next/server";
import { getSessionUserId } from "@/lib/session";
import {
  deleteListing,
  getListing,
  updateListing,
} from "@/lib/marketplace/service";
import { MarketplaceError } from "@/lib/marketplace/errors";

function fail(error: unknown, fallback: string) {
  if (error instanceof MarketplaceError) {
    return NextResponse.json(
      { error: error.message, code: error.code },
      { status: error.status },
    );
  }
  console.error(fallback, error);
  return NextResponse.json({ error: fallback }, { status: 500 });
}

/**
 * GET /api/marketplace/[id] — one listing (REMOVED ones 404 for
 * everyone except moderators).
 *
 * PATCH /api/marketplace/[id] — owner edits fields and/or sets status
 * ACTIVE|SOLD (mark sold / available again). A moderator
 * (content.moderate) may only send { status: "REMOVED" }.
 *
 * DELETE /api/marketplace/[id] — owner deletes for real; a moderator
 * soft-removes (audit-logged).
 */
export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const userId = await getSessionUserId();
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    const { id } = await params;
    const listing = await getListing(userId, id);
    return NextResponse.json({ listing });
  } catch (error) {
    return fail(error, "Could not load the listing.");
  }
}

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const userId = await getSessionUserId();
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    const { id } = await params;
    const body = (await req.json().catch(() => ({}))) as Record<
      string,
      unknown
    >;
    const listing = await updateListing(userId, id, body);
    return NextResponse.json({ listing });
  } catch (error) {
    return fail(error, "Could not update the listing.");
  }
}

export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const userId = await getSessionUserId();
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    const { id } = await params;
    const result = await deleteListing(userId, id);
    return NextResponse.json(result);
  } catch (error) {
    return fail(error, "Could not delete the listing.");
  }
}
