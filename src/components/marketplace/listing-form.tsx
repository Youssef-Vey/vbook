"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ImagePlus, Loader2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/components/ui/use-toast";
import { useLocale } from "@/components/locale-provider";
import type { TranslationKey } from "@/lib/i18n/dictionaries";
import {
  LISTING_CATEGORIES,
  LISTING_CONDITIONS,
  LISTING_LIMITS,
  type ListingCategory,
  type ListingCondition,
  type PublicListing,
} from "@/lib/marketplace/types";
import { CATEGORY_LABEL_KEYS, CONDITION_LABEL_KEYS } from "./listing-card";

const ERROR_KEYS: Record<string, TranslationKey> = {
  "invalid-title": "marketplace.error.invalidTitle",
  "invalid-description": "marketplace.error.invalidDescription",
  "invalid-price": "marketplace.error.invalidPrice",
  "invalid-category": "marketplace.error.invalidCategory",
  "invalid-condition": "marketplace.error.invalidCondition",
  "invalid-photos": "marketplace.error.invalidPhotos",
};

const selectClass =
  "h-11 w-full rounded-2xl border border-input bg-card/60 px-3 text-base outline-none transition-colors focus:border-primary/50 sm:text-sm";

/**
 * Create / edit listing form. Photos go through the existing
 * /api/upload flow (folder "marketplace", Supabase) exactly like post
 * media; the listing itself is created/patched as JSON with the
 * returned URLs. Validation mirrors the server limits and error codes
 * map to translated messages.
 */
export function ListingForm({ existing }: { existing?: PublicListing }) {
  const { t } = useLocale();
  const router = useRouter();
  const { toast } = useToast();
  const fileInput = useRef<HTMLInputElement>(null);

  const [title, setTitle] = useState(existing?.title ?? "");
  const [description, setDescription] = useState(existing?.description ?? "");
  const [price, setPrice] = useState(
    existing ? String(existing.price) : "",
  );
  const [category, setCategory] = useState<ListingCategory>(
    existing?.category ?? "BOOKS",
  );
  const [condition, setCondition] = useState<ListingCondition>(
    existing?.condition ?? "GOOD",
  );
  const [photos, setPhotos] = useState<string[]>(existing?.photos ?? []);
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleFiles(files: FileList | null) {
    if (!files || files.length === 0) return;
    const room = LISTING_LIMITS.photosMax - photos.length;
    const picked = [...files].slice(0, Math.max(room, 0));
    if (picked.length === 0) {
      setError(t("marketplace.error.invalidPhotos"));
      return;
    }
    setUploading(true);
    setError(null);
    try {
      for (const file of picked) {
        const form = new FormData();
        form.append("file", file);
        form.append("folder", "marketplace");
        const res = await fetch("/api/upload", { method: "POST", body: form });
        const data = (await res.json().catch(() => ({}))) as {
          url?: string;
          kind?: string;
        };
        if (!res.ok || !data.url || data.kind === "VIDEO") {
          throw new Error("upload failed");
        }
        const url = data.url;
        setPhotos((prev) =>
          prev.length >= LISTING_LIMITS.photosMax ? prev : [...prev, url],
        );
      }
    } catch {
      toast({
        title: t("marketplace.form.uploadFailed"),
        variant: "destructive",
      });
    } finally {
      setUploading(false);
      if (fileInput.current) fileInput.current.value = "";
    }
  }

  function clientError(): string | null {
    const trimmed = title.trim();
    if (
      trimmed.length < LISTING_LIMITS.titleMin ||
      trimmed.length > LISTING_LIMITS.titleMax
    ) {
      return t("marketplace.error.invalidTitle");
    }
    if (description.trim().length > LISTING_LIMITS.descriptionMax) {
      return t("marketplace.error.invalidDescription");
    }
    const priceNumber = Number(price);
    if (
      !Number.isInteger(priceNumber) ||
      priceNumber < LISTING_LIMITS.priceMin ||
      priceNumber > LISTING_LIMITS.priceMax
    ) {
      return t("marketplace.error.invalidPrice");
    }
    if (
      photos.length < LISTING_LIMITS.photosMin ||
      photos.length > LISTING_LIMITS.photosMax
    ) {
      return t("marketplace.error.invalidPhotos");
    }
    return null;
  }

  async function submit() {
    const invalid = clientError();
    if (invalid) {
      setError(invalid);
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch(
        existing ? `/api/marketplace/${existing.id}` : "/api/marketplace",
        {
          method: existing ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: title.trim(),
            description: description.trim(),
            price: Number(price),
            category,
            condition,
            photos,
          }),
        },
      );
      const data = (await res.json().catch(() => ({}))) as {
        listing?: PublicListing;
        code?: string;
      };
      if (!res.ok || !data.listing) {
        const key = data.code ? ERROR_KEYS[data.code] : undefined;
        setError(
          key
            ? t(key)
            : existing
              ? t("marketplace.form.updateError")
              : t("marketplace.form.createError"),
        );
        return;
      }
      router.push(`/marketplace/${data.listing.id}`);
      router.refresh();
    } catch {
      setError(
        existing
          ? t("marketplace.form.updateError")
          : t("marketplace.form.createError"),
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <h1 className="text-2xl font-extrabold">
        {existing ? t("marketplace.editTitle") : t("marketplace.newTitle")}
      </h1>

      <Card>
        <CardContent className="space-y-5 pt-6">
          <div className="space-y-2">
            <Label>{t("marketplace.form.photos")}</Label>
            <div className="flex flex-wrap gap-2">
              {photos.map((photo, i) => (
                <div
                  key={photo}
                  className="relative h-24 w-24 overflow-hidden rounded-2xl bg-muted"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={photo}
                    alt=""
                    className="h-full w-full object-cover"
                  />
                  <button
                    type="button"
                    aria-label={t("marketplace.form.removePhoto")}
                    onClick={() =>
                      setPhotos((prev) => prev.filter((_, j) => j !== i))
                    }
                    className="glass absolute end-1 top-1 flex h-7 w-7 items-center justify-center rounded-full border border-border/50 transition-transform active:scale-90"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              ))}
              {photos.length < LISTING_LIMITS.photosMax && (
                <button
                  type="button"
                  disabled={uploading}
                  onClick={() => fileInput.current?.click()}
                  className="flex h-24 w-24 flex-col items-center justify-center gap-1 rounded-2xl border border-dashed border-border bg-card/60 text-xs font-semibold text-muted-foreground transition-colors hover:border-primary/50 hover:text-foreground disabled:opacity-60"
                >
                  {uploading ? (
                    <Loader2 className="h-6 w-6 animate-spin" />
                  ) : (
                    <ImagePlus className="h-6 w-6" />
                  )}
                  {t("marketplace.form.addPhotos")}
                </button>
              )}
            </div>
            <input
              ref={fileInput}
              type="file"
              accept="image/*"
              multiple
              hidden
              onChange={(e) => void handleFiles(e.target.files)}
            />
            <p className="text-xs text-muted-foreground">
              {t("marketplace.form.photosHint")}
            </p>
          </div>

          <div className="space-y-2">
            <Label htmlFor="listing-title">{t("marketplace.form.title")}</Label>
            <Input
              id="listing-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={t("marketplace.form.titlePlaceholder")}
              maxLength={LISTING_LIMITS.titleMax}
              className="rounded-2xl"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-2">
              <Label htmlFor="listing-price">
                {t("marketplace.form.price")}
              </Label>
              <Input
                id="listing-price"
                value={price}
                onChange={(e) =>
                  setPrice(e.target.value.replace(/[^\d]/g, ""))
                }
                placeholder={t("marketplace.form.pricePlaceholder")}
                inputMode="numeric"
                className="rounded-2xl"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="listing-category">
                {t("marketplace.form.category")}
              </Label>
              <select
                id="listing-category"
                value={category}
                onChange={(e) =>
                  setCategory(e.target.value as ListingCategory)
                }
                className={selectClass}
              >
                {LISTING_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {t(CATEGORY_LABEL_KEYS[cat])}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="listing-condition">
                {t("marketplace.form.condition")}
              </Label>
              <select
                id="listing-condition"
                value={condition}
                onChange={(e) =>
                  setCondition(e.target.value as ListingCondition)
                }
                className={selectClass}
              >
                {LISTING_CONDITIONS.map((cond) => (
                  <option key={cond} value={cond}>
                    {t(CONDITION_LABEL_KEYS[cond])}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="listing-description">
              {t("marketplace.form.description")}
            </Label>
            <Textarea
              id="listing-description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={t("marketplace.form.descriptionPlaceholder")}
              maxLength={LISTING_LIMITS.descriptionMax}
              rows={5}
              className="rounded-2xl"
            />
          </div>

          {error && (
            <p
              role="alert"
              className="rounded-2xl border border-destructive/50 bg-destructive/10 px-3 py-2 text-sm text-destructive"
            >
              {error}
            </p>
          )}

          <div className="flex gap-2">
            <Button
              className="min-h-[48px] flex-1 rounded-full"
              disabled={submitting || uploading}
              onClick={() => void submit()}
            >
              {submitting
                ? existing
                  ? t("marketplace.form.saving")
                  : t("marketplace.form.publishing")
                : existing
                  ? t("marketplace.form.saveChanges")
                  : t("marketplace.form.publish")}
            </Button>
            <Button
              variant="outline"
              className="min-h-[48px] rounded-full"
              disabled={submitting}
              onClick={() => router.back()}
            >
              {t("common.cancel")}
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
