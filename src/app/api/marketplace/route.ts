import { NextResponse } from "next/server";
import { getSessionUserId } from "@/lib/session";
import { browseListings, createListing } from "@/lib/marketplace/service";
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
 * GET /api/marketplace — browse ACTIVE listings.
 * Query: ?q= (title/description search), ?category=BOOKS|…,
 * ?sort=newest|priceAsc|priceDesc, ?limit= (default 40, max 100),
 * ?offset=. Sold and removed listings never appear here.
 *
 * POST /api/marketplace — create a listing.
 * Body: { title, description?, price (whole DH > 0), category,
 *         condition, photos: [https URLs, 1–5] }
 */
export async function GET(req: Request) {
  const userId = await getSessionUserId();
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    const params = new URL(req.url).searchParams;
    const listings = await browseListings(userId, {
      q: params.get("q"),
      category: params.get("category"),
      sort: params.get("sort"),
      limit: Number(params.get("limit")) || undefined,
      offset: Number(params.get("offset")) || undefined,
    });
    return NextResponse.json({ listings });
  } catch (error) {
    return fail(error, "Could not load listings.");
  }
}

export async function POST(req: Request) {
  const userId = await getSessionUserId();
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    const body = (await req.json().catch(() => ({}))) as Record<
      string,
      unknown
    >;
    const listing = await createListing(userId, body);
    return NextResponse.json({ listing }, { status: 201 });
  } catch (error) {
    return fail(error, "Could not create the listing.");
  }
}
