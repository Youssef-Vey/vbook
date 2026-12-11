"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useLocale } from "@/components/locale-provider";
import type { TranslationKey } from "@/lib/i18n/dictionaries";

/**
 * /settings/privacy — choose who can see your profile and posts.
 * Saved to User.privacy via PATCH /api/auth/me.
 * PUBLIC: everyone · FRIENDS: friends only · PRIVATE: only you.
 */
type Privacy = "PUBLIC" | "FRIENDS" | "PRIVATE";

const OPTIONS: { value: Privacy; title: TranslationKey; desc: TranslationKey }[] = [
  { value: "PUBLIC", title: "settings.public", desc: "settings.publicDesc" },
  {
    value: "FRIENDS",
    title: "settings.friendsOnly",
    desc: "settings.friendsOnlyDesc",
  },
  { value: "PRIVATE", title: "settings.private", desc: "settings.privateDesc" },
];

export default function PrivacyPage() {
  const { t } = useLocale();
  const [privacy, setPrivacy] = useState<Privacy>("PUBLIC");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetch("/api/auth/me")
      .then((r) => r.json())
      .then((data: { user?: { privacy?: Privacy } }) => {
        if (data.user?.privacy) setPrivacy(data.user.privacy);
      })
      .catch(() => setError(t("settings.loadPrivacyError")))
      .finally(() => setLoading(false));
  }, []);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSaved(null);
    setSaving(true);
    try {
      const res = await fetch("/api/auth/me", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ privacy }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data?.error ?? t("settings.savePrivacyError"));
        return;
      }
      setSaved(t("settings.privacySaved"));
    } catch {
      setError(t("common.somethingWrong"));
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <p className="text-muted-foreground">{t("common.loading")}</p>;

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <h1 className="text-[28px] font-extrabold tracking-tight">{t("settings.privacy")}</h1>
      <Card>
        <CardHeader>
          <CardTitle>{t("settings.whoCanSee")}</CardTitle>
          <CardDescription>
            {t("settings.whoCanSeeDesc")}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={onSubmit} className="space-y-4">
            {error ? (
              <p role="alert" className="rounded-md border border-destructive/50 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                {error}
              </p>
            ) : null}
            {saved ? (
              <p role="status" className="rounded-md border border-green-600/50 bg-green-600/10 px-3 py-2 text-sm text-green-700 dark:text-green-400">
                {saved}
              </p>
            ) : null}
            <div className="space-y-3" role="radiogroup" aria-label={t("settings.privacy")}>
              {OPTIONS.map((opt) => (
                <label
                  key={opt.value}
                  className={`flex cursor-pointer items-start gap-3 rounded-md border p-3 ${
                    privacy === opt.value ? "border-primary bg-accent" : ""
                  }`}
                >
                  <input
                    type="radio"
                    name="privacy"
                    value={opt.value}
                    checked={privacy === opt.value}
                    onChange={() => setPrivacy(opt.value)}
                    className="mt-1"
                  />
                  <span>
                    <span className="block text-sm font-medium">{t(opt.title)}</span>
                    <span className="block text-sm text-muted-foreground">{t(opt.desc)}</span>
                  </span>
                </label>
              ))}
            </div>
            <Label className="sr-only" htmlFor="privacy-save">
              {t("settings.savePrivacy")}
            </Label>
            <Button id="privacy-save" type="submit" disabled={saving}>
              {saving ? t("settings.saving") : t("settings.savePrivacy")}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
