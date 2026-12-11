import { NextResponse } from "next/server";
import { getSessionUserId } from "@/lib/session";
import { myListings } from "@/lib/marketplace/service";
import { MarketplaceError } from "@/lib/marketplace/errors";

/** GET /api/marketplace/mine — my ACTIVE + SOLD listings, newest first. */
export async function GET() {
  const userId = await getSessionUserId();
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    const listings = await myListings(userId);
    return NextResponse.json({ listings });
  } catch (error) {
    if (error instanceof MarketplaceError) {
      return NextResponse.json(
        { error: error.message, code: error.code },
        { status: error.status },
      );
    }
    console.error("my listings failed", error);
    return NextResponse.json(
      { error: "Could not load your listings." },
      { status: 500 },
    );
  }
}
