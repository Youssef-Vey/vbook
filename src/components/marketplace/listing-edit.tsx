"use client";

import { useEffect, useState } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { useLocale } from "@/components/locale-provider";
import type { PublicListing } from "@/lib/marketplace/types";
import { ListingForm } from "./listing-form";

/** Loads the listing, then renders the shared form in edit mode. */
export function ListingEdit({ id }: { id: string }) {
  const { t } = useLocale();
  const [listing, setListing] = useState<PublicListing | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/marketplace/${id}`)
      .then(async (res) => {
        if (!res.ok) throw new Error("load failed");
        return (await res.json()) as { listing: PublicListing };
      })
      .then((data) => {
        if (cancelled) return;
        if (!data.listing.isMine) setFailed(true);
        else setListing(data.listing);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [id]);

  if (failed) {
    return (
      <div className="mx-auto max-w-2xl rounded-3xl border border-dashed border-border px-4 py-12 text-center">
        <p className="text-sm text-muted-foreground">
          {t("marketplace.notFound")}
        </p>
      </div>
    );
  }
  if (!listing) {
    return (
      <div className="mx-auto max-w-2xl space-y-4">
        <Skeleton className="h-8 w-1/3" />
        <Skeleton className="h-96 w-full rounded-3xl" />
      </div>
    );
  }
  return <ListingForm existing={listing} />;
}
