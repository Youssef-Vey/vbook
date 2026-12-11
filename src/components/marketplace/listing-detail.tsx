"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Check,
  Heart,
  MessageCircle,
  Pencil,
  Share2,
  ShieldAlert,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/components/ui/use-toast";
import { useLocale } from "@/components/locale-provider";
import { formatRelativeTime } from "@/lib/i18n/format";
import { cn } from "@/lib/utils";
import type { PublicListing } from "@/lib/marketplace/types";
import {
  CATEGORY_LABEL_KEYS,
  CONDITION_LABEL_KEYS,
  sellerInitials,
} from "./listing-card";

/**
 * Listing detail: photo gallery, price/description/meta, seller card,
 * message-the-seller (existing 1:1 conversations; a brand-new thread
 * gets a prefilled first message), favorite + share, and owner /
 * moderator actions.
 */
export function ListingDetail({ id }: { id: string }) {
  const { t, locale } = useLocale();
  const router = useRouter();
  const { toast } = useToast();
  const [listing, setListing] = useState<PublicListing | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [photoIndex, setPhotoIndex] = useState(0);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/marketplace/${id}`);
      if (!res.ok) {
        setNotFound(true);
        return;
      }
      const data = (await res.json()) as { listing: PublicListing };
      setListing(data.listing);
    } catch {
      setNotFound(true);
    }
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  function failToast() {
    toast({ title: t("marketplace.actionError"), variant: "destructive" });
  }

  async function toggleFavorite() {
    if (!listing || busy) return;
    setBusy(true);
    const next = !listing.isFavorite;
    try {
      const res = await fetch(`/api/marketplace/${id}/favorite`, {
        method: next ? "POST" : "DELETE",
      });
      if (!res.ok) throw new Error("favorite failed");
      setListing({ ...listing, isFavorite: next });
      toast({
        title: next
          ? t("marketplace.favoriteAdded")
          : t("marketplace.favoriteRemoved"),
      });
    } catch {
      failToast();
    } finally {
      setBusy(false);
    }
  }

  async function messageSeller() {
    if (!listing || busy) return;
    setBusy(true);
    try {
      const res = await fetch("/api/conversations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ recipientId: listing.seller.id }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        conversation?: { id: string };
      };
      if (!res.ok || !data.conversation?.id) {
        throw new Error("conversation failed");
      }
      // 201 = brand-new thread: drop in the prefilled first message.
      // An existing conversation is just opened, untouched.
      if (res.status === 201) {
        await fetch(`/api/conversations/${data.conversation.id}/messages`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            content: t("marketplace.messagePrefill", { title: listing.title }),
          }),
        }).catch(() => undefined);
      }
      router.push(
        `/messages?conversationId=${encodeURIComponent(data.conversation.id)}`,
      );
    } catch {
      toast({
        title: t("marketplace.messageError"),
        variant: "destructive",
      });
      setBusy(false);
    }
  }

  async function share() {
    const url = window.location.href;
    try {
      if (navigator.share) {
        await navigator.share({ title: listing?.title, url });
        return;
      }
      throw new Error("no share api");
    } catch {
      try {
        await navigator.clipboard.writeText(url);
        toast({ title: t("marketplace.linkCopied") });
      } catch {
        failToast();
      }
    }
  }

  async function patchListing(body: Record<string, unknown>, doneTitle: string) {
    if (!listing || busy) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/marketplace/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = (await res.json().catch(() => ({}))) as {
        listing?: PublicListing;
      };
      if (!res.ok || !data.listing) throw new Error("patch failed");
      setListing(data.listing);
      toast({ title: doneTitle });
    } catch {
      failToast();
    } finally {
      setBusy(false);
    }
  }

  async function deleteListing() {
    if (!listing || busy) return;
    if (!window.confirm(t("marketplace.deleteConfirm"))) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/marketplace/${id}`, { method: "DELETE" });
      if (!res.ok) throw new Error("delete failed");
      toast({ title: t("marketplace.deleted") });
      router.push("/marketplace");
    } catch {
      failToast();
      setBusy(false);
    }
  }

  async function removeListing() {
    if (!listing || busy) return;
    if (!window.confirm(t("marketplace.removeConfirm"))) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/marketplace/${id}`, { method: "DELETE" });
      if (!res.ok) throw new Error("remove failed");
      toast({ title: t("marketplace.removed") });
      router.push("/marketplace");
    } catch {
      failToast();
      setBusy(false);
    }
  }

  if (notFound) {
    return (
      <div className="mx-auto max-w-3xl space-y-4">
        <BackLink label={t("marketplace.back")} />
        <div className="rounded-3xl border border-dashed border-border px-4 py-12 text-center">
          <p className="text-sm text-muted-foreground">
            {t("marketplace.notFound")}
          </p>
        </div>
      </div>
    );
  }

  if (!listing) {
    return (
      <div className="mx-auto max-w-3xl space-y-4">
        <Skeleton className="aspect-[4/3] w-full rounded-3xl" />
        <Skeleton className="h-8 w-1/3" />
        <Skeleton className="h-5 w-2/3" />
        <Skeleton className="h-24 w-full rounded-3xl" />
      </div>
    );
  }

  const sold = listing.status === "SOLD";
  const removed = listing.status === "REMOVED";

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <BackLink label={t("marketplace.back")} />

      <div className="relative overflow-hidden rounded-3xl bg-muted shadow-soft">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={listing.photos[photoIndex]}
          alt={listing.title}
          className={cn(
            "aspect-[4/3] w-full object-cover",
            (sold || removed) && "opacity-60 grayscale",
          )}
        />
        {sold && (
          <span className="absolute inset-0 flex items-center justify-center">
            <Badge className="px-4 py-1.5 text-base">
              {t("marketplace.sold")}
            </Badge>
          </span>
        )}
        {removed && (
          <span className="absolute inset-0 flex items-center justify-center">
            <Badge variant="destructive" className="px-4 py-1.5 text-base">
              {t("marketplace.removed")}
            </Badge>
          </span>
        )}
      </div>

      {listing.photos.length > 1 && (
        <div className="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {listing.photos.map((photo, i) => (
            <button
              key={photo}
              type="button"
              onClick={() => setPhotoIndex(i)}
              aria-label={`${i + 1} / ${listing.photos.length}`}
              aria-pressed={photoIndex === i}
              className={cn(
                "h-16 w-20 shrink-0 overflow-hidden rounded-2xl border-2 transition-all",
                photoIndex === i
                  ? "border-primary shadow-glow"
                  : "border-transparent opacity-70 hover:opacity-100",
              )}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={photo} alt="" className="h-full w-full object-cover" />
            </button>
          ))}
        </div>
      )}

      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-3xl font-extrabold">
            {t("marketplace.price", {
              price: new Intl.NumberFormat(locale).format(listing.price),
            })}
          </p>
          <Badge variant="secondary">
            {t(CONDITION_LABEL_KEYS[listing.condition])}
          </Badge>
          <Badge variant="outline">
            {t(CATEGORY_LABEL_KEYS[listing.category])}
          </Badge>
          {listing.isMine && (
            <Badge variant="outline">{t("marketplace.yourListing")}</Badge>
          )}
        </div>
        <h1 className="text-xl font-bold leading-snug">{listing.title}</h1>
        <p className="text-sm text-muted-foreground">
          {formatRelativeTime(listing.createdAt, locale)}
        </p>
      </div>

      {!listing.isMine && !removed && (
        <div className="flex flex-wrap gap-2">
          <Button
            className="min-h-[48px] flex-1 rounded-full"
            onClick={() => void messageSeller()}
            disabled={busy || sold}
          >
            <MessageCircle /> {t("marketplace.messageSeller")}
          </Button>
          <Button
            variant="secondary"
            className="min-h-[48px] rounded-full"
            onClick={() => void toggleFavorite()}
            disabled={busy}
            aria-pressed={listing.isFavorite}
          >
            <Heart
              className={cn(
                listing.isFavorite && "fill-rose-500 text-rose-500",
              )}
            />
            {listing.isFavorite
              ? t("marketplace.saved")
              : t("marketplace.save")}
          </Button>
          <Button
            variant="outline"
            className="min-h-[48px] rounded-full"
            onClick={() => void share()}
            aria-label={t("marketplace.share")}
          >
            <Share2 /> {t("marketplace.share")}
          </Button>
        </div>
      )}

      {listing.isMine && !removed && (
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="secondary" className="min-h-[48px] rounded-full">
            <Link href={`/marketplace/${listing.id}/edit`}>
              <Pencil /> {t("common.edit")}
            </Link>
          </Button>
          {sold ? (
            <Button
              className="min-h-[48px] rounded-full"
              disabled={busy}
              onClick={() =>
                void patchListing(
                  { status: "ACTIVE" },
                  t("marketplace.markedAvailable"),
                )
              }
            >
              <Check /> {t("marketplace.markAvailable")}
            </Button>
          ) : (
            <Button
              className="min-h-[48px] rounded-full"
              disabled={busy}
              onClick={() =>
                void patchListing(
                  { status: "SOLD" },
                  t("marketplace.markedSold"),
                )
              }
            >
              <Check /> {t("marketplace.markSold")}
            </Button>
          )}
          <Button
            variant="outline"
            className="min-h-[48px] rounded-full text-destructive hover:text-destructive"
            disabled={busy}
            onClick={() => void deleteListing()}
          >
            <Trash2 /> {t("marketplace.delete")}
          </Button>
          <Button
            variant="outline"
            className="min-h-[48px] rounded-full"
            onClick={() => void share()}
            aria-label={t("marketplace.share")}
          >
            <Share2 /> {t("marketplace.share")}
          </Button>
        </div>
      )}

      {listing.canModerate && !listing.isMine && !removed && (
        <Button
          variant="outline"
          className="min-h-[44px] rounded-full text-destructive hover:text-destructive"
          disabled={busy}
          onClick={() => void removeListing()}
        >
          <ShieldAlert /> {t("marketplace.removeListing")}
        </Button>
      )}

      <Card>
        <CardContent className="space-y-2 pt-6">
          <h2 className="font-bold">{t("marketplace.description")}</h2>
          <p className="whitespace-pre-wrap text-sm leading-relaxed text-muted-foreground">
            {listing.description || t("marketplace.noDescription")}
          </p>
          <div className="flex flex-wrap gap-x-6 gap-y-1 pt-2 text-sm">
            <span>
              <span className="text-muted-foreground">
                {t("marketplace.category")}:{" "}
              </span>
              <span className="font-semibold">
                {t(CATEGORY_LABEL_KEYS[listing.category])}
              </span>
            </span>
            <span>
              <span className="text-muted-foreground">
                {t("marketplace.condition")}:{" "}
              </span>
              <span className="font-semibold">
                {t(CONDITION_LABEL_KEYS[listing.condition])}
              </span>
            </span>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="pt-6">
          <h2 className="mb-3 font-bold">{t("marketplace.seller")}</h2>
          <Link
            href={`/profile/${listing.seller.username}`}
            className="flex items-center gap-3"
          >
            <Avatar className="h-12 w-12 ring-2 ring-primary/30">
              <AvatarImage
                src={listing.seller.avatarUrl ?? undefined}
                alt={listing.seller.username}
              />
              <AvatarFallback>
                {sellerInitials(listing.seller.name, listing.seller.username)}
              </AvatarFallback>
            </Avatar>
            <span className="min-w-0">
              <span className="block truncate font-semibold">
                {listing.seller.name ?? listing.seller.username}
              </span>
              <span className="block truncate text-sm text-muted-foreground">
                @{listing.seller.username}
                {listing.seller.department
                  ? ` · ${t("marketplace.branch", { branch: listing.seller.department })}`
                  : ""}
              </span>
            </span>
            <span className="ms-auto shrink-0 text-sm font-semibold text-primary">
              {t("common.viewProfile")}
            </span>
          </Link>
        </CardContent>
      </Card>

      <p className="flex items-start gap-2 rounded-3xl border border-primary/20 bg-primary/5 px-4 py-3 text-sm text-muted-foreground">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
        {t("marketplace.safety")}
      </p>
    </div>
  );
}

function BackLink({ label }: { label: string }) {
  return (
    <Link
      href="/marketplace"
      className="inline-flex min-h-[44px] items-center gap-1.5 text-sm font-semibold text-muted-foreground transition-colors hover:text-foreground"
    >
      <ArrowLeft className="h-4 w-4 rtl:rotate-180" /> {label}
    </Link>
  );
}
