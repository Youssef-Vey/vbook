"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { Camera, ImagePlus, Upload } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

/**
 * /settings — edit profile (name, bio, class, department, school ID,
 * avatar / cover photos) and change password.
 *
 * Photos can be uploaded from a file (POST /api/upload, folders
 * "avatars"/"covers") or pasted as a URL. When Supabase storage is not
 * configured the upload fails honestly with a 503 and the URL field
 * stays as a fallback — no fake success is ever shown.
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

const STORAGE_NOT_CONFIGURED_MSG =
  "Photo upload needs Supabase storage connected — ask the admin to connect it. You can still paste an image URL below instead.";

function PhotoField({
  kind,
  label,
  currentUrl,
  onUploaded,
  onUrlChange,
}: {
  kind: "avatar" | "cover";
  label: string;
  currentUrl: string;
  onUploaded: (url: string) => void;
  onUrlChange: (url: string) => void;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploaded, setUploaded] = useState(false);

  useEffect(() => {
    return () => {
      if (preview) URL.revokeObjectURL(preview);
    };
  }, [preview]);

  function pickFile(f: File | undefined) {
    if (!f) return;
    setUploadError(null);
    setUploaded(false);
    setFile(f);
    setPreview((old) => {
      if (old) URL.revokeObjectURL(old);
      return URL.createObjectURL(f);
    });
  }

  async function upload() {
    if (!file || uploading) return;
    setUploading(true);
    setUploadError(null);
    setUploaded(false);
    try {
      const form = new FormData();
      form.append("file", file);
      form.append("folder", kind === "avatar" ? "avatars" : "covers");
      const res = await fetch("/api/upload", { method: "POST", body: form });
      const data = (await res.json().catch(() => ({}))) as {
        url?: string;
        error?: string;
      };
      if (!res.ok || !data.url) {
        if (res.status === 503 || data.error === "storage-not-configured") {
          setUploadError(STORAGE_NOT_CONFIGURED_MSG);
        } else {
          setUploadError(data.error ?? "Upload failed. Please try again.");
        }
        return;
      }
      onUploaded(data.url);
      setUploaded(true);
      setFile(null);
      setPreview((old) => {
        if (old) URL.revokeObjectURL(old);
        return null;
      });
    } catch {
      setUploadError("Upload failed. Please try again.");
    } finally {
      setUploading(false);
    }
  }

  const shownUrl = preview ?? currentUrl;

  return (
    <div className="space-y-2">
      <Label>{label}</Label>
      {kind === "avatar" ? (
        <div className="flex items-center gap-4">
          <Avatar className="h-20 w-20">
            <AvatarImage src={shownUrl || undefined} alt="Profile picture preview" />
            <AvatarFallback>
              <Camera className="h-6 w-6" />
            </AvatarFallback>
          </Avatar>
          <div className="flex flex-col items-start gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => fileRef.current?.click()}
              disabled={uploading}
            >
              <ImagePlus /> Choose photo
            </Button>
            {file ? (
              <Button type="button" size="sm" onClick={() => void upload()} disabled={uploading}>
                <Upload /> {uploading ? "Uploading…" : "Upload photo"}
              </Button>
            ) : null}
          </div>
        </div>
      ) : (
        <div className="space-y-2">
          <div className="relative h-32 overflow-hidden rounded-xl bg-muted">
            {shownUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={shownUrl} alt="Cover preview" className="h-full w-full object-cover" />
            ) : (
              <div className="flex h-full w-full items-center justify-center bg-gradient-to-r from-primary/40 via-muted to-primary/30 text-sm text-muted-foreground">
                No cover photo yet
              </div>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => fileRef.current?.click()}
              disabled={uploading}
            >
              <ImagePlus /> Choose cover photo
            </Button>
            {file ? (
              <Button type="button" size="sm" onClick={() => void upload()} disabled={uploading}>
                <Upload /> {uploading ? "Uploading…" : "Upload cover"}
              </Button>
            ) : null}
          </div>
        </div>
      )}
      <input
        ref={fileRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif"
        className="hidden"
        onChange={(e) => {
          pickFile(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      {file ? (
        <p className="text-xs text-muted-foreground">
          Selected: {file.name} — click Upload to send it.
        </p>
      ) : null}
      {uploadError ? (
        <p role="alert" className="rounded-md border border-destructive/50 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {uploadError}
        </p>
      ) : null}
      {uploaded ? (
        <p role="status" className="rounded-md border border-green-600/50 bg-green-600/10 px-3 py-2 text-sm text-green-700 dark:text-green-400">
          Photo uploaded and saved to your profile.
        </p>
      ) : null}
      <div className="space-y-1">
        <Label htmlFor={`${kind}Url`} className="text-xs text-muted-foreground">
          Or paste an image URL
        </Label>
        <Input
          id={`${kind}Url`}
          type="url"
          value={currentUrl}
          onChange={(e) => onUrlChange(e.target.value)}
          placeholder="https://…"
        />
      </div>
    </div>
  );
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
      window.dispatchEvent(new Event("veebook:profile-updated"));
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  /** Save an uploaded photo URL straight away (used by the photo pickers). */
  async function savePhotoUrl(key: "avatarUrl" | "coverUrl", url: string) {
    const next = { ...form, [key]: url };
    setForm(next);
    setError(null);
    setSaved(null);
    setSaving(true);
    try {
      const res = await fetch("/api/auth/me", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(next),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data?.error ?? "Photo uploaded, but it could not be saved to your profile. Try saving again.");
        return;
      }
      setSaved("Profile saved.");
      window.dispatchEvent(new Event("veebook:profile-updated"));
    } catch {
      setError("Photo uploaded, but it could not be saved to your profile. Try saving again.");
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

      <Card className="overflow-hidden">
        <CardHeader>
          <CardTitle>Profile</CardTitle>
          <CardDescription>
            @{me?.username} · {me?.email}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {/* Facebook-style live preview: cover banner + overlapping avatar. */}
          <div className="mb-6">
            <div className="relative h-36 overflow-hidden rounded-xl bg-muted sm:h-44">
              {form.coverUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={form.coverUrl} alt="Cover preview" className="h-full w-full object-cover" />
              ) : (
                <div className="h-full w-full bg-gradient-to-r from-primary/40 via-muted to-primary/30" />
              )}
            </div>
            <div className="-mt-10 ml-4 flex items-end gap-3">
              <Avatar className="h-20 w-20 border-4 border-card">
                <AvatarImage src={form.avatarUrl || undefined} alt="Profile picture preview" />
                <AvatarFallback className="text-xl">
                  {(form.name || me?.username || "?").slice(0, 2).toUpperCase()}
                </AvatarFallback>
              </Avatar>
              <div className="pb-1">
                <p className="text-lg font-bold leading-tight">{form.name || me?.username}</p>
                <p className="text-sm text-muted-foreground">@{me?.username}</p>
              </div>
            </div>
          </div>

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
            <PhotoField
              kind="avatar"
              label="Profile picture"
              currentUrl={form.avatarUrl}
              onUploaded={(url) => void savePhotoUrl("avatarUrl", url)}
              onUrlChange={(url) => set("avatarUrl", url)}
            />
            <PhotoField
              kind="cover"
              label="Cover photo"
              currentUrl={form.coverUrl}
              onUploaded={(url) => void savePhotoUrl("coverUrl", url)}
              onUrlChange={(url) => set("coverUrl", url)}
            />
            <Button type="submit" disabled={saving} className="rounded-full">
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
            <Button type="submit" disabled={pwSaving} className="rounded-full">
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
          <Button asChild variant="outline" className="mt-3 rounded-full">
            <Link href="/settings/privacy">Manage privacy</Link>
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
