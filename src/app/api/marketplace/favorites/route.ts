import { NextResponse } from "next/server";
import { getSessionUserId } from "@/lib/session";
import { favoriteListings } from "@/lib/marketplace/service";
import { MarketplaceError } from "@/lib/marketplace/errors";

/** GET /api/marketplace/favorites — my saved listings, newest save first. */
export async function GET() {
  const userId = await getSessionUserId();
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    const listings = await favoriteListings(userId);
    return NextResponse.json({ listings });
  } catch (error) {
    if (error instanceof MarketplaceError) {
      return NextResponse.json(
        { error: error.message, code: error.code },
        { status: error.status },
      );
    }
    console.error("favorite listings failed", error);
    return NextResponse.json(
      { error: "Could not load your favorites." },
      { status: 500 },
    );
  }
}
