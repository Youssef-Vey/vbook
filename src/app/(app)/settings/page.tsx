"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

/**
 * /settings — edit profile (name, bio, class, department, school ID,
 * avatar / cover image URLs) and change password.
 *
 * Avatar / cover are URL fields for now: file upload is owned by the feed
 * phase via the Supabase storage helper (src/lib/storage.ts) — paste the
 * URL of an already-uploaded image here. No upload endpoint is invented
 * in the auth phase.
 */
interface MeResponse {
  user: {
    id: string;
    name: string | null;
    username: string;
    email: string;
    bio: string | null;
    avatarUrl: string | null;
    coverUrl: string | null;
    className: string | null;
    department: string | null;
    schoolId: string | null;
    privacy: string;
  };
}

export default function SettingsPage() {
  const [me, setMe] = useState<MeResponse["user"] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    name: "",
    bio: "",
    className: "",
    department: "",
    schoolId: "",
    avatarUrl: "",
    coverUrl: "",
  });

  const [pw, setPw] = useState({
    currentPassword: "",
    newPassword: "",
    confirmPassword: "",
  });
  const [pwError, setPwError] = useState<string | null>(null);
  const [pwSaved, setPwSaved] = useState<string | null>(null);
  const [pwSaving, setPwSaving] = useState(false);

  useEffect(() => {
    fetch("/api/auth/me")
      .then((r) => r.json())
      .then((data: MeResponse) => {
        if (!data.user) throw new Error("not signed in");
        setMe(data.user);
        setForm({
          name: data.user.name ?? "",
          bio: data.user.bio ?? "",
          className: data.user.className ?? "",
          department: data.user.department ?? "",
          schoolId: data.user.schoolId ?? "",
          avatarUrl: data.user.avatarUrl ?? "",
          coverUrl: data.user.coverUrl ?? "",
        });
      })
      .catch(() => setError("Could not load your profile. Please reload."))
      .finally(() => setLoading(false));
  }, []);

  function set<K extends keyof typeof form>(key: K, value: string) {
    setForm((f) => ({ ...f, [key]: value }));
  }

  async function saveProfile(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSaved(null);
    setSaving(true);
    try {
      const res = await fetch("/api/auth/me", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const issues = Array.isArray(data?.issues)
          ? data.issues.map((i: { message: string }) => i.message).join(" ")
          : null;
        setError(data?.error ?? issues ?? "Could not save your profile.");
        return;
      }
      setSaved("Profile saved.");
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  async function changePassword(e: FormEvent) {
    e.preventDefault();
    setPwError(null);
    setPwSaved(null);
    setPwSaving(true);
    try {
      const res = await fetch("/api/auth/change-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(pw),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const issues = Array.isArray(data?.issues)
          ? data.issues.map((i: { message: string }) => i.message).join(" ")
          : null;
        setPwError(data?.error ?? issues ?? "Could not change your password.");
        return;
      }
      setPwSaved("Password changed.");
      setPw({ currentPassword: "", newPassword: "", confirmPassword: "" });
    } catch {
      setPwError("Something went wrong. Please try again.");
    } finally {
      setPwSaving(false);
    }
  }

  if (loading) {
    return <p className="text-muted-foreground">Loading your settings…</p>;
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <h1 className="text-2xl font-bold">Settings</h1>

      <Card>
        <CardHeader>
          <CardTitle>Profile</CardTitle>
          <CardDescription>
            @{me?.username} · {me?.email}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={saveProfile} className="space-y-4">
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
            <div className="space-y-2">
              <Label htmlFor="name">Name</Label>
              <Input id="name" value={form.name} onChange={(e) => set("name", e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="bio">Bio</Label>
              <Textarea
                id="bio"
                value={form.bio}
                maxLength={500}
                onChange={(e) => set("bio", e.target.value)}
                placeholder="Tell your classmates a little about yourself…"
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="className">Class</Label>
                <Input id="className" value={form.className} onChange={(e) => set("className", e.target.value)} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="department">Department</Label>
                <Input id="department" value={form.department} onChange={(e) => set("department", e.target.value)} />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="schoolId">School ID</Label>
              <Input id="schoolId" value={form.schoolId} onChange={(e) => set("schoolId", e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="avatarUrl">Avatar image URL</Label>
              <Input
                id="avatarUrl"
                type="url"
                value={form.avatarUrl}
                onChange={(e) => set("avatarUrl", e.target.value)}
                placeholder="https://…"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="coverUrl">Cover image URL</Label>
              <Input
                id="coverUrl"
                type="url"
                value={form.coverUrl}
                onChange={(e) => set("coverUrl", e.target.value)}
                placeholder="https://…"
              />
              <p className="text-xs text-muted-foreground">
                Paste the URL of an image already uploaded (e.g. via Supabase
                storage). Direct file upload from this page is coming with the
                feed phase — no upload endpoint exists yet.
              </p>
            </div>
            <Button type="submit" disabled={saving}>
              {saving ? "Saving…" : "Save profile"}
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Change password</CardTitle>
          <CardDescription>Min. 8 characters, with a letter and a number.</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={changePassword} className="space-y-4">
            {pwError ? (
              <p role="alert" className="rounded-md border border-destructive/50 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                {pwError}
              </p>
            ) : null}
            {pwSaved ? (
              <p role="status" className="rounded-md border border-green-600/50 bg-green-600/10 px-3 py-2 text-sm text-green-700 dark:text-green-400">
                {pwSaved}
              </p>
            ) : null}
            <div className="space-y-2">
              <Label htmlFor="currentPassword">Current password</Label>
              <Input
                id="currentPassword"
                type="password"
                autoComplete="current-password"
                value={pw.currentPassword}
                onChange={(e) => setPw((p) => ({ ...p, currentPassword: e.target.value }))}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="newPassword">New password</Label>
              <Input
                id="newPassword"
                type="password"
                autoComplete="new-password"
                value={pw.newPassword}
                onChange={(e) => setPw((p) => ({ ...p, newPassword: e.target.value }))}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="confirmPassword">Confirm new password</Label>
              <Input
                id="confirmPassword"
                type="password"
                autoComplete="new-password"
                value={pw.confirmPassword}
                onChange={(e) => setPw((p) => ({ ...p, confirmPassword: e.target.value }))}
              />
            </div>
            <Button type="submit" disabled={pwSaving}>
              {pwSaving ? "Changing…" : "Change password"}
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Privacy</CardTitle>
          <CardDescription>Who can see your profile and posts.</CardDescription>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-muted-foreground">
            Current setting: <strong>{me?.privacy ?? "PUBLIC"}</strong>
          </p>
          <Button asChild variant="outline" className="mt-3">
            <Link href="/settings/privacy">Manage privacy</Link>
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
