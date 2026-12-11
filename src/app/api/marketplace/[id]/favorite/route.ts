import { NextResponse } from "next/server";
import { getSessionUserId } from "@/lib/session";
import { setFavorite } from "@/lib/marketplace/service";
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
 * POST /api/marketplace/[id]/favorite — save a listing to favorites.
 * DELETE /api/marketplace/[id]/favorite — remove it. Both idempotent.
 */
export async function POST(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const userId = await getSessionUserId();
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    const { id } = await params;
    return NextResponse.json(await setFavorite(userId, id, true));
  } catch (error) {
    return fail(error, "Could not save the listing.");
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
    return NextResponse.json(await setFavorite(userId, id, false));
  } catch (error) {
    return fail(error, "Could not unsave the listing.");
  }
}
