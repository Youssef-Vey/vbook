/**
 * Shared types + catalog for the Marketplace section.
 *
 * Pure module (no DB, no secrets) so client components and server code
 * can both import it. Category/condition values mirror the Prisma enums
 * in prisma/schema.prisma.
 */

export const LISTING_CATEGORIES = [
  "BOOKS",
  "ELECTRONICS",
  "SCHOOL_SUPPLIES",
  "CLOTHES",
  "SPORTS",
  "OTHER",
] as const;
export type ListingCategory = (typeof LISTING_CATEGORIES)[number];

export const LISTING_CONDITIONS = ["NEW", "LIKE_NEW", "GOOD"] as const;
export type ListingCondition = (typeof LISTING_CONDITIONS)[number];

export type ListingStatus = "ACTIVE" | "SOLD" | "REMOVED";

export const LISTING_SORTS = ["newest", "priceAsc", "priceDesc"] as const;
export type ListingSort = (typeof LISTING_SORTS)[number];

export function isListingCategory(value: unknown): value is ListingCategory {
  return (
    typeof value === "string" &&
    (LISTING_CATEGORIES as readonly string[]).includes(value)
  );
}

export function isListingCondition(value: unknown): value is ListingCondition {
  return (
    typeof value === "string" &&
    (LISTING_CONDITIONS as readonly string[]).includes(value)
  );
}

export function isListingSort(value: unknown): value is ListingSort {
  return (
    typeof value === "string" &&
    (LISTING_SORTS as readonly string[]).includes(value)
  );
}

/** Validation limits shared by the form (client) and service (server). */
export const LISTING_LIMITS = {
  titleMin: 3,
  titleMax: 80,
  descriptionMax: 2000,
  priceMin: 1,
  priceMax: 1_000_000,
  photosMin: 1,
  photosMax: 5,
} as const;

export interface ListingSeller {
  id: string;
  name: string | null;
  username: string;
  avatarUrl: string | null;
  /** Branch (User.department), shown on the seller card. */
  department: string | null;
}

/** A listing as sent to clients (never includes email/password fields). */
export interface PublicListing {
  id: string;
  title: string;
  description: string;
  /** Price in Moroccan dirhams (whole DH). */
  price: number;
  category: ListingCategory;
  condition: ListingCondition;
  photos: string[];
  status: ListingStatus;
  createdAt: string;
  updatedAt: string;
  seller: ListingSeller;
  /** Viewer-relative flags. */
  isMine: boolean;
  isFavorite: boolean;
  /** Viewer may moderate (content.moderate scope or SUPER_ADMIN). */
  canModerate: boolean;
}
