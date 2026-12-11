"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Heart, PackageOpen, Plus, Search, ShieldCheck, Store } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useLocale } from "@/components/locale-provider";
import { cn } from "@/lib/utils";
import {
  LISTING_CATEGORIES,
  type ListingCategory,
  type ListingSort,
  type PublicListing,
} from "@/lib/marketplace/types";
import { CATEGORY_LABEL_KEYS, ListingCard } from "./listing-card";

type Tab = "browse" | "mine" | "favorites";
type CategoryFilter = ListingCategory | "ALL";

/**
 * Marketplace home: browse grid with search / category chips / sort,
 * plus My listings and Favorites tabs. Sold listings never appear in
 * Browse (the API excludes them); they show greyed in the other tabs.
 */
export function MarketplaceBrowse() {
  const { t } = useLocale();
  const [tab, setTab] = useState<Tab>("browse");
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<CategoryFilter>("ALL");
  const [sort, setSort] = useState<ListingSort>("newest");
  const [listings, setListings] = useState<PublicListing[] | null>(null);
  const [error, setError] = useState(false);
  const requestSeq = useRef(0);

  const load = useCallback(async () => {
    const seq = ++requestSeq.current;
    setError(false);
    try {
      let url = "/api/marketplace";
      if (tab === "mine") url = "/api/marketplace/mine";
      else if (tab === "favorites") url = "/api/marketplace/favorites";
      else {
        const params = new URLSearchParams();
        if (query.trim()) params.set("q", query.trim());
        if (category !== "ALL") params.set("category", category);
        if (sort !== "newest") params.set("sort", sort);
        const qs = params.toString();
        if (qs) url = `${url}?${qs}`;
      }
      const res = await fetch(url);
      if (!res.ok) throw new Error("load failed");
      const data = (await res.json()) as { listings: PublicListing[] };
      if (requestSeq.current === seq) setListings(data.listings ?? []);
    } catch {
      if (requestSeq.current === seq) {
        setListings([]);
        setError(true);
      }
    }
  }, [tab, query, category, sort]);

  // Debounce search typing; tab/category/sort changes load immediately
  // through the same effect (300ms is imperceptible for taps).
  useEffect(() => {
    setListings(null);
    const timer = setTimeout(() => void load(), tab === "browse" ? 300 : 0);
    return () => clearTimeout(timer);
  }, [load, tab]);

  const tabs: { id: Tab; label: string }[] = [
    { id: "browse", label: t("marketplace.tab.browse") },
    { id: "mine", label: t("marketplace.tab.mine") },
    { id: "favorites", label: t("marketplace.tab.favorites") },
  ];

  const emptyMessage =
    tab === "mine"
      ? t("marketplace.empty.mine")
      : tab === "favorites"
        ? t("marketplace.empty.favorites")
        : query.trim() || category !== "ALL"
          ? t("marketplace.empty.search")
          : t("marketplace.empty.browse");

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-extrabold">
            <Store className="h-7 w-7 text-primary" />
            {t("marketplace.title")}
          </h1>
          <p className="text-sm text-muted-foreground">
            {t("marketplace.subtitle")}
          </p>
        </div>
        <Button asChild className="rounded-full">
          <Link href="/marketplace/new">
            <Plus /> {t("marketplace.sell")}
          </Link>
        </Button>
      </div>

      <p className="flex items-start gap-2 rounded-3xl border border-primary/20 bg-primary/5 px-4 py-3 text-sm text-muted-foreground">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
        {t("marketplace.safety")}
      </p>

      <div
        className="flex gap-1 rounded-full bg-muted/70 p-1.5"
        role="tablist"
        aria-label={t("marketplace.title")}
      >
        {tabs.map(({ id, label }) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            onClick={() => setTab(id)}
            className={cn(
              "min-h-[44px] flex-1 rounded-full px-2 text-sm font-semibold transition-all duration-200 active:scale-95",
              tab === id
                ? "bg-brand-gradient text-white shadow-glow"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === "browse" && (
        <div className="space-y-3">
          <div className="flex gap-2">
            <div className="relative min-w-0 flex-1">
              <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t("marketplace.searchPlaceholder")}
                className="rounded-full ps-9"
                aria-label={t("common.search")}
              />
            </div>
            <select
              value={sort}
              onChange={(e) => setSort(e.target.value as ListingSort)}
              aria-label={t("marketplace.sort.label")}
              className="h-10 shrink-0 rounded-full border border-input bg-card/60 px-3 text-sm font-medium outline-none transition-colors focus:border-primary/50"
            >
              <option value="newest">{t("marketplace.sort.newest")}</option>
              <option value="priceAsc">{t("marketplace.sort.priceAsc")}</option>
              <option value="priceDesc">
                {t("marketplace.sort.priceDesc")}
              </option>
            </select>
          </div>
          <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {(["ALL", ...LISTING_CATEGORIES] as CategoryFilter[]).map(
              (cat) => (
                <button
                  key={cat}
                  type="button"
                  aria-pressed={category === cat}
                  onClick={() => setCategory(cat)}
                  className={cn(
                    "min-h-[40px] shrink-0 whitespace-nowrap rounded-full border px-4 text-sm font-semibold transition-all duration-200 active:scale-95",
                    category === cat
                      ? "border-transparent bg-brand-gradient text-white shadow-glow"
                      : "border-border bg-card/60 text-muted-foreground hover:text-foreground",
                  )}
                >
                  {cat === "ALL"
                    ? t("marketplace.category.all")
                    : t(CATEGORY_LABEL_KEYS[cat])}
                </button>
              ),
            )}
          </div>
        </div>
      )}

      {listings === null ? (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="space-y-2">
              <Skeleton className="aspect-[4/3] w-full rounded-3xl" />
              <Skeleton className="h-4 w-1/2" />
              <Skeleton className="h-4 w-3/4" />
            </div>
          ))}
        </div>
      ) : error ? (
        <div className="rounded-3xl border border-destructive/40 bg-destructive/5 px-4 py-8 text-center">
          <p className="text-sm text-destructive">
            {t("marketplace.loadError")}
          </p>
          <Button
            variant="outline"
            className="mt-3 rounded-full"
            onClick={() => void load()}
          >
            {t("common.tryAgain")}
          </Button>
        </div>
      ) : listings.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-border px-4 py-12 text-center">
          {tab === "favorites" ? (
            <Heart className="mx-auto h-10 w-10 text-muted-foreground/60" />
          ) : (
            <PackageOpen className="mx-auto h-10 w-10 text-muted-foreground/60" />
          )}
          <p className="mx-auto mt-3 max-w-sm text-sm text-muted-foreground">
            {emptyMessage}
          </p>
          {tab !== "favorites" && (
            <Button asChild className="mt-4 rounded-full">
              <Link href="/marketplace/new">
                <Plus /> {t("marketplace.sell")}
              </Link>
            </Button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4">
          {listings.map((listing) => (
            <ListingCard key={listing.id} listing={listing} />
          ))}
        </div>
      )}
    </div>
  );
}
