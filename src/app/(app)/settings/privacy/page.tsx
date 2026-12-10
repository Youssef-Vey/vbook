"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

/**
 * /settings/privacy — choose who can see your profile and posts.
 * Saved to User.privacy via PATCH /api/auth/me.
 * PUBLIC: everyone · FRIENDS: friends only · PRIVATE: only you.
 */
type Privacy = "PUBLIC" | "FRIENDS" | "PRIVATE";

const OPTIONS: { value: Privacy; title: string; desc: string }[] = [
  {
    value: "PUBLIC",
    title: "Public",
    desc: "Anyone can see your profile and posts.",
  },
  {
    value: "FRIENDS",
    title: "Friends only",
    desc: "Only your friends can see your posts. Others see a limited profile.",
  },
  {
    value: "PRIVATE",
    title: "Private",
    desc: "Only you can see your full profile and posts.",
  },
];

export default function PrivacyPage() {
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
      .catch(() => setError("Could not load your current setting."))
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
        setError(data?.error ?? "Could not save your privacy setting.");
        return;
      }
      setSaved("Privacy setting saved.");
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <p className="text-muted-foreground">Loading…</p>;

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <h1 className="text-2xl font-bold">Privacy</h1>
      <Card>
        <CardHeader>
          <CardTitle>Who can see your profile?</CardTitle>
          <CardDescription>
            This is stored on your account and honoured on your profile page
            and in the feed.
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
            <div className="space-y-3" role="radiogroup" aria-label="Privacy">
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
                    <span className="block text-sm font-medium">{opt.title}</span>
                    <span className="block text-sm text-muted-foreground">{opt.desc}</span>
                  </span>
                </label>
              ))}
            </div>
            <Label className="sr-only" htmlFor="privacy-save">
              Save privacy setting
            </Label>
            <Button id="privacy-save" type="submit" disabled={saving}>
              {saving ? "Saving…" : "Save privacy setting"}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
