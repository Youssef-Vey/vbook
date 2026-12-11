import { db } from "@/lib/db";
import { hasScope } from "@/lib/admin-scopes";
import { AUDIT_ACTIONS, writeAudit } from "@/lib/audit";
import { MarketplaceError } from "./errors";
import {
  LISTING_LIMITS,
  isListingCategory,
  isListingCondition,
  isListingSort,
  type ListingCategory,
  type ListingCondition,
  type ListingSort,
  type PublicListing,
} from "./types";

/**
 * Marketplace service — all listing rules live here; API routes are thin
 * (auth + JSON). Every function takes the viewer's userId.
 *
 * Visibility: browse shows ACTIVE only; SOLD listings stay visible on
 * their detail page, in "my listings" and in favorites; REMOVED
 * listings are invisible to everyone except moderators
 * (content.moderate scope / SUPER_ADMIN), who remove listings softly
 * (status = REMOVED, audit-logged). Owners delete their own listings
 * for real.
 */

const sellerSelect = {
  id: true,
  name: true,
  username: true,
  avatarUrl: true,
  department: true,
} as const;

interface Viewer {
  id: string;
  canModerate: boolean;
}

async function loadViewer(userId: string): Promise<Viewer> {
  const user = await db.user.findUnique({
    where: { id: userId },
    select: { role: true, adminScopes: true },
  });
  return {
    id: userId,
    canModerate: hasScope(user?.role, user?.adminScopes, "content.moderate"),
  };
}

type ListingRow = {
  id: string;
  sellerId: string;
  title: string;
  description: string;
  price: number;
  category: ListingCategory;
  condition: ListingCondition;
  photos: string[];
  status: "ACTIVE" | "SOLD" | "REMOVED";
  createdAt: Date;
  updatedAt: Date;
  seller: PublicListing["seller"];
};

function serialize(
  row: ListingRow,
  viewer: Viewer,
  favoriteIds: ReadonlySet<string>,
): PublicListing {
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    price: row.price,
    category: row.category,
    condition: row.condition,
    photos: row.photos,
    status: row.status,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    seller: row.seller,
    isMine: row.sellerId === viewer.id,
    isFavorite: favoriteIds.has(row.id),
    canModerate: viewer.canModerate,
  };
}

async function favoriteIdSet(userId: string): Promise<Set<string>> {
  const rows = await db.listingFavorite.findMany({
    where: { userId },
    select: { listingId: true },
  });
  return new Set(rows.map((r) => r.listingId));
}

async function findListing(id: string): Promise<ListingRow | null> {
  const row = await db.listing.findUnique({
    where: { id },
    include: { seller: { select: sellerSelect } },
  });
  return row as ListingRow | null;
}

/** Listing visible to this viewer, or throws 404 (REMOVED hides from non-mods). */
async function visibleListing(
  viewer: Viewer,
  id: string,
): Promise<ListingRow> {
  const row = await findListing(id);
  if (!row || (row.status === "REMOVED" && !viewer.canModerate)) {
    throw new MarketplaceError("not-found", "Listing not found.", 404);
  }
  return row;
}

// ---------------------------------------------------------------------------
// Validation
// ---------------------------------------------------------------------------

export interface ListingInput {
  title: string;
  description: string;
  price: number;
  category: ListingCategory;
  condition: ListingCondition;
  photos: string[];
}

function validateTitle(value: unknown): string {
  const title = typeof value === "string" ? value.trim() : "";
  if (
    title.length < LISTING_LIMITS.titleMin ||
    title.length > LISTING_LIMITS.titleMax
  ) {
    throw new MarketplaceError(
      "invalid-title",
      `Title must be ${LISTING_LIMITS.titleMin}–${LISTING_LIMITS.titleMax} characters.`,
    );
  }
  return title;
}

function validateDescription(value: unknown): string {
  if (value === undefined || value === null) return "";
  if (typeof value !== "string") {
    throw new MarketplaceError("invalid-description", "Invalid description.");
  }
  const description = value.trim();
  if (description.length > LISTING_LIMITS.descriptionMax) {
    throw new MarketplaceError(
      "invalid-description",
      `Description must be at most ${LISTING_LIMITS.descriptionMax} characters.`,
    );
  }
  return description;
}

function validatePrice(value: unknown): number {
  if (
    typeof value !== "number" ||
    !Number.isInteger(value) ||
    value < LISTING_LIMITS.priceMin ||
    value > LISTING_LIMITS.priceMax
  ) {
    throw new MarketplaceError(
      "invalid-price",
      `Price must be a whole number between ${LISTING_LIMITS.priceMin} and ${LISTING_LIMITS.priceMax} DH.`,
    );
  }
  return value;
}

function validatePhotos(value: unknown): string[] {
  if (!Array.isArray(value)) {
    throw new MarketplaceError("invalid-photos", "Photos are required.");
  }
  const photos = [...new Set(value)];
  if (
    photos.length < LISTING_LIMITS.photosMin ||
    photos.length > LISTING_LIMITS.photosMax
  ) {
    throw new MarketplaceError(
      "invalid-photos",
      `Add between ${LISTING_LIMITS.photosMin} and ${LISTING_LIMITS.photosMax} photos.`,
    );
  }
  for (const photo of photos) {
    let ok = false;
    if (typeof photo === "string" && photo.length <= 2048) {
      try {
        ok = new URL(photo).protocol === "https:";
      } catch {
        ok = false;
      }
    }
    if (!ok) {
      throw new MarketplaceError(
        "invalid-photos",
        "Photo URLs must be https links from the upload flow.",
      );
    }
  }
  return photos as string[];
}

function validateFullInput(body: Record<string, unknown>): ListingInput {
  if (!isListingCategory(body.category)) {
    throw new MarketplaceError("invalid-category", "Pick a category.");
  }
  if (!isListingCondition(body.condition)) {
    throw new MarketplaceError("invalid-condition", "Pick a condition.");
  }
  return {
    title: validateTitle(body.title),
    description: validateDescription(body.description),
    price: validatePrice(body.price),
    category: body.category,
    condition: body.condition,
    photos: validatePhotos(body.photos),
  };
}

// ---------------------------------------------------------------------------
// Browse / read
// ---------------------------------------------------------------------------

export interface BrowseParams {
  q?: string | null;
  category?: string | null;
  sort?: string | null;
  limit?: number;
  offset?: number;
}

export async function browseListings(
  userId: string,
  params: BrowseParams,
): Promise<PublicListing[]> {
  const viewer = await loadViewer(userId);
  const q = params.q?.trim() ?? "";
  const category = isListingCategory(params.category)
    ? params.category
    : undefined;
  const sort: ListingSort = isListingSort(params.sort) ? params.sort : "newest";
  const limit = Math.min(Math.max(params.limit ?? 40, 1), 100);
  const offset = Math.max(params.offset ?? 0, 0);

  const rows = await db.listing.findMany({
    where: {
      status: "ACTIVE",
      ...(category ? { category } : {}),
      ...(q
        ? {
            OR: [
              { title: { contains: q, mode: "insensitive" as const } },
              { description: { contains: q, mode: "insensitive" as const } },
            ],
          }
        : {}),
    },
    orderBy:
      sort === "priceAsc"
        ? [{ price: "asc" as const }, { createdAt: "desc" as const }]
        : sort === "priceDesc"
          ? [{ price: "desc" as const }, { createdAt: "desc" as const }]
          : [{ createdAt: "desc" as const }],
    take: limit,
    skip: offset,
    include: { seller: { select: sellerSelect } },
  });
  const favorites = await favoriteIdSet(userId);
  return (rows as ListingRow[]).map((row) => serialize(row, viewer, favorites));
}

export async function getListing(
  userId: string,
  id: string,
): Promise<PublicListing> {
  const viewer = await loadViewer(userId);
  const row = await visibleListing(viewer, id);
  const favorites = await favoriteIdSet(userId);
  return serialize(row, viewer, favorites);
}

export async function myListings(userId: string): Promise<PublicListing[]> {
  const viewer = await loadViewer(userId);
  const rows = await db.listing.findMany({
    where: { sellerId: userId, status: { in: ["ACTIVE", "SOLD"] } },
    orderBy: [{ createdAt: "desc" as const }],
    include: { seller: { select: sellerSelect } },
  });
  const favorites = await favoriteIdSet(userId);
  return (rows as ListingRow[]).map((row) => serialize(row, viewer, favorites));
}

export async function favoriteListings(
  userId: string,
): Promise<PublicListing[]> {
  const viewer = await loadViewer(userId);
  const rows = await db.listingFavorite.findMany({
    where: { userId, listing: { status: { in: ["ACTIVE", "SOLD"] } } },
    orderBy: [{ createdAt: "desc" as const }],
    include: {
      listing: { include: { seller: { select: sellerSelect } } },
    },
  });
  const favorites = new Set(rows.map((r) => r.listingId));
  return rows.map((r) =>
    serialize(r.listing as ListingRow, viewer, favorites),
  );
}

// ---------------------------------------------------------------------------
// Create / update / delete
// ---------------------------------------------------------------------------

export async function createListing(
  userId: string,
  body: Record<string, unknown>,
): Promise<PublicListing> {
  const viewer = await loadViewer(userId);
  const input = validateFullInput(body);
  const row = await db.listing.create({
    data: { sellerId: userId, ...input },
    include: { seller: { select: sellerSelect } },
  });
  return serialize(row as ListingRow, viewer, new Set());
}

export async function updateListing(
  userId: string,
  id: string,
  body: Record<string, unknown>,
): Promise<PublicListing> {
  const viewer = await loadViewer(userId);
  const row = await visibleListing(viewer, id);
  const isOwner = row.sellerId === userId;

  if (!isOwner) {
    // Moderators may only remove; anything else is forbidden.
    if (viewer.canModerate && body.status === "REMOVED") {
      const updated = await db.listing.update({
        where: { id },
        data: { status: "REMOVED" },
        include: { seller: { select: sellerSelect } },
      });
      await writeAudit({
        actorId: userId,
        action: AUDIT_ACTIONS.CONTENT_REMOVED,
        targetType: "Listing",
        targetId: id,
        details: { title: row.title, sellerId: row.sellerId },
      });
      const favorites = await favoriteIdSet(userId);
      return serialize(updated as ListingRow, viewer, favorites);
    }
    throw new MarketplaceError(
      "forbidden",
      "You can only edit your own listings.",
      403,
    );
  }

  const data: Partial<ListingInput> & { status?: "ACTIVE" | "SOLD" } = {};
  if (body.title !== undefined) data.title = validateTitle(body.title);
  if (body.description !== undefined) {
    data.description = validateDescription(body.description);
  }
  if (body.price !== undefined) data.price = validatePrice(body.price);
  if (body.category !== undefined) {
    if (!isListingCategory(body.category)) {
      throw new MarketplaceError("invalid-category", "Pick a category.");
    }
    data.category = body.category;
  }
  if (body.condition !== undefined) {
    if (!isListingCondition(body.condition)) {
      throw new MarketplaceError("invalid-condition", "Pick a condition.");
    }
    data.condition = body.condition;
  }
  if (body.photos !== undefined) data.photos = validatePhotos(body.photos);
  if (body.status !== undefined) {
    if (body.status !== "ACTIVE" && body.status !== "SOLD") {
      throw new MarketplaceError(
        "invalid-status",
        "Status must be ACTIVE or SOLD.",
      );
    }
    data.status = body.status;
  }
  if (Object.keys(data).length === 0) {
    throw new MarketplaceError("empty-update", "Nothing to update.");
  }

  const updated = await db.listing.update({
    where: { id },
    data,
    include: { seller: { select: sellerSelect } },
  });
  const favorites = await favoriteIdSet(userId);
  return serialize(updated as ListingRow, viewer, favorites);
}

/**
 * Owner: hard delete. Moderator (non-owner): soft remove + audit log.
 * Returns what happened so the client can toast accurately.
 */
export async function deleteListing(
  userId: string,
  id: string,
): Promise<{ deleted: boolean; removed: boolean }> {
  const viewer = await loadViewer(userId);
  const row = await visibleListing(viewer, id);

  if (row.sellerId === userId) {
    await db.listing.delete({ where: { id } });
    return { deleted: true, removed: false };
  }
  if (viewer.canModerate) {
    if (row.status !== "REMOVED") {
      await db.listing.update({
        where: { id },
        data: { status: "REMOVED" },
      });
      await writeAudit({
        actorId: userId,
        action: AUDIT_ACTIONS.CONTENT_REMOVED,
        targetType: "Listing",
        targetId: id,
        details: { title: row.title, sellerId: row.sellerId },
      });
    }
    return { deleted: false, removed: true };
  }
  throw new MarketplaceError(
    "forbidden",
    "You can only delete your own listings.",
    403,
  );
}

// ---------------------------------------------------------------------------
// Favorites
// ---------------------------------------------------------------------------

export async function setFavorite(
  userId: string,
  id: string,
  favorite: boolean,
): Promise<{ isFavorite: boolean }> {
  const viewer = await loadViewer(userId);
  await visibleListing(viewer, id);
  if (favorite) {
    await db.listingFavorite.upsert({
      where: { userId_listingId: { userId, listingId: id } },
      create: { userId, listingId: id },
      update: {},
    });
  } else {
    await db.listingFavorite.deleteMany({
      where: { userId, listingId: id },
    });
  }
  return { isFavorite: favorite };
}
