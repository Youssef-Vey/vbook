"use client";

import Link from "next/link";
import { Heart } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { useLocale } from "@/components/locale-provider";
import { cn } from "@/lib/utils";
import type { TranslationKey } from "@/lib/i18n/dictionaries";
import type {
  ListingCategory,
  ListingCondition,
  PublicListing,
} from "@/lib/marketplace/types";

export const CATEGORY_LABEL_KEYS: Record<ListingCategory, TranslationKey> = {
  BOOKS: "marketplace.category.books",
  ELECTRONICS: "marketplace.category.electronics",
  SCHOOL_SUPPLIES: "marketplace.category.schoolSupplies",
  CLOTHES: "marketplace.category.clothes",
  SPORTS: "marketplace.category.sports",
  OTHER: "marketplace.category.other",
};

export const CONDITION_LABEL_KEYS: Record<ListingCondition, TranslationKey> = {
  NEW: "marketplace.condition.new",
  LIKE_NEW: "marketplace.condition.likeNew",
  GOOD: "marketplace.condition.good",
};

export function sellerInitials(name: string | null, username: string): string {
  const source = name?.trim() || username;
  return source
    .split(/\s+/)
    .map((w) => w[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

/**
 * Marketplace grid card: cover photo, price, title, condition chip and
 * seller. Sold listings render greyed with a Sold badge (they only
 * appear in My listings / Favorites — browse excludes them).
 */
export function ListingCard({ listing }: { listing: PublicListing }) {
  const { t, locale } = useLocale();
  const sold = listing.status === "SOLD";
  return (
    <Link href={`/marketplace/${listing.id}`} className="group block">
      <Card className="overflow-hidden transition-all duration-200 group-hover:-translate-y-0.5 group-hover:shadow-lift">
        <div className="relative aspect-[4/3] overflow-hidden bg-muted">
          {/* Plain <img>: photo URLs are user uploads on Supabase; the
              feed renders media the same way. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={listing.photos[0]}
            alt={listing.title}
            loading="lazy"
            className={cn(
              "h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]",
              sold && "opacity-60 grayscale",
            )}
          />
          <Badge
            variant="secondary"
            className="glass absolute start-2 top-2 border-border/50"
          >
            {t(CONDITION_LABEL_KEYS[listing.condition])}
          </Badge>
          {listing.isFavorite && (
            <span className="glass absolute end-2 top-2 flex h-7 w-7 items-center justify-center rounded-full border border-border/50">
              <Heart className="h-4 w-4 fill-rose-500 text-rose-500" />
            </span>
          )}
          {sold && (
            <span className="absolute inset-0 flex items-center justify-center">
              <Badge className="px-3 py-1 text-sm">
                {t("marketplace.sold")}
              </Badge>
            </span>
          )}
        </div>
        <div className="space-y-1 p-3">
          <p className="text-base font-extrabold leading-tight">
            {t("marketplace.price", {
              price: new Intl.NumberFormat(locale).format(listing.price),
            })}
          </p>
          <p className="truncate text-sm font-medium">{listing.title}</p>
          <div className="flex items-center gap-1.5 pt-0.5 text-xs text-muted-foreground">
            <Avatar className="h-5 w-5">
              <AvatarImage
                src={listing.seller.avatarUrl ?? undefined}
                alt={listing.seller.username}
              />
              <AvatarFallback className="text-[9px]">
                {sellerInitials(listing.seller.name, listing.seller.username)}
              </AvatarFallback>
            </Avatar>
            <span className="truncate">
              {listing.seller.name ?? listing.seller.username}
            </span>
          </div>
        </div>
      </Card>
    </Link>
  );
}
