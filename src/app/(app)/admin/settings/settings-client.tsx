"use client";

import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  api,
  ErrorBox,
  Loading,
} from "@/app/(app)/admin/_components/shared";
import type { SystemSettings } from "@/lib/validations/admin";

/**
 * System settings — reads GET /api/admin/settings (env-driven defaults).
 *
 * ⚠️ PERSISTENCE LIMITATION (shown in the UI, not hidden): there is no
 * Settings model in the database, so the server cannot persist these values.
 * PUT answers 501 SETTINGS_NOT_PERSISTED. When that happens this page saves
 * the form to THIS BROWSER's localStorage only (key
 * vbook_admin_settings_override) as a demo override, and says so plainly.
 * The override is loaded on mount and can be cleared. Nothing here is
 * presented as a server-side setting. See README "System settings" for the
 * exact model/migration that makes this persistent.
 */

const LOCAL_KEY = "vbook_admin_settings_override";

interface SettingsResponse {
  settings: SystemSettings;
  persistent: boolean;
  source: string;
  notice: string;
}

function Toggle({
  label,
  hint,
  checked,
  onChange,
}: {
  label: string;
  hint: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <label className="flex items-start justify-between gap-4 border-b py-3 last:border-0">
      <span>
        <span className="block text-sm font-medium">{label}</span>
        <span className="block text-xs text-muted-foreground">{hint}</span>
      </span>
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="mt-1 h-5 w-5 accent-primary"
      />
    </label>
  );
}

export default function AdminSettingsClient() {
  const [settings, setSettings] = useState<SystemSettings | null>(null);
  const [persistent, setPersistent] = useState(true);
  const [serverNotice, setServerNotice] = useState("");
  const [localOverride, setLocalOverride] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [savedNote, setSavedNote] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const res = await api<SettingsResponse>("/api/admin/settings");
    if (res.ok && res.data) {
      // A local demo override (this browser only) wins over env defaults.
      const raw = localStorage.getItem(LOCAL_KEY);
      if (raw) {
        try {
          setSettings(JSON.parse(raw) as SystemSettings);
          setLocalOverride(true);
        } catch {
          setSettings(res.data.settings);
        }
      } else {
        setSettings(res.data.settings);
      }
      setPersistent(res.data.persistent);
      setServerNotice(res.data.notice);
    } else {
      setError(res.error ?? "Could not load settings");
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  function update(patch: Partial<SystemSettings>) {
    setSettings((s) => (s ? { ...s, ...patch } : s));
    setSavedNote(null);
  }

  async function save() {
    if (!settings) return;
    setSaving(true);
    setSavedNote(null);
    setError(null);
    const res = await api("/api/admin/settings", {
      method: "PUT",
      body: JSON.stringify(settings),
    });
    if (res.ok) {
      setSavedNote("Settings saved on the server.");
      setLocalOverride(false);
      localStorage.removeItem(LOCAL_KEY);
    } else {
      // Expected until the Settings model exists: 501 → local demo override.
      localStorage.setItem(LOCAL_KEY, JSON.stringify(settings));
      setLocalOverride(true);
      setSavedNote(
        "Server cannot persist settings yet (no Settings model — see the notice below). " +
          "Your values were saved in THIS BROWSER ONLY (localStorage) as a demo override. " +
          "They do not affect other admins or the server."
      );
    }
    setSaving(false);
  }

  function clearLocalOverride() {
    localStorage.removeItem(LOCAL_KEY);
    setLocalOverride(false);
    setSavedNote(null);
    void load();
  }

  if (loading) return <Loading label="Loading settings…" />;
  if (!settings) return <ErrorBox error={error ?? "Could not load settings"} />;

  return (
    <div className="space-y-4">
      <ErrorBox error={error} />

      {!persistent && (
        <div
          role="alert"
          className="rounded-md border border-amber-500/50 bg-amber-500/10 px-4 py-3 text-sm"
        >
          <p className="font-medium">Settings are not persisted yet</p>
          <p className="mt-1 text-muted-foreground">{serverNotice}</p>
          <p className="mt-1 text-muted-foreground">
            To make them persistent, add the SystemSetting model from the README
            (“System settings” section), run the migration, and update PUT
            /api/admin/settings to upsert the singleton row. Until then, saving
            below stores a demo override in this browser only.
          </p>
          {localOverride && (
            <Button size="sm" variant="outline" className="mt-2" onClick={clearLocalOverride}>
              Clear local demo override
            </Button>
          )}
        </div>
      )}

      {savedNote && (
        <div
          role="status"
          className="rounded-md border border-primary/50 bg-primary/10 px-4 py-3 text-sm"
        >
          {savedNote}
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">School &amp; registration</CardTitle>
        </CardHeader>
        <CardContent>
          <label className="mb-1 block text-xs font-medium" htmlFor="school-name">
            School name
          </label>
          <Input
            id="school-name"
            value={settings.schoolName}
            maxLength={100}
            onChange={(e) => update({ schoolName: e.target.value })}
          />
          <label className="mb-1 mt-4 block text-xs font-medium" htmlFor="domains">
            Allowed email domains (comma-separated, e.g. school.edu, student.school.edu)
          </label>
          <Input
            id="domains"
            value={settings.allowedEmailDomains.join(", ")}
            onChange={(e) =>
              update({
                allowedEmailDomains: e.target.value
                  .split(",")
                  .map((d) => d.trim().toLowerCase())
                  .filter(Boolean),
              })
            }
            placeholder="leave empty to allow any domain"
          />
          <p className="mt-1 text-xs text-muted-foreground">
            Default comes from the ALLOWED_EMAIL_DOMAINS environment variable.
          </p>
          <div className="mt-4">
            <Toggle
              label="Registration open"
              hint="When off, the registration form rejects new sign-ups."
              checked={settings.registrationOpen}
              onChange={(v) => update({ registrationOpen: v })}
            />
            <Toggle
              label="Require email verification"
              hint="New accounts must verify their email before signing in."
              checked={settings.requireEmailVerification}
              onChange={(v) => update({ requireEmailVerification: v })}
            />
            <Toggle
              label="Require admin approval"
              hint="New accounts start PENDING and need an admin to approve them."
              checked={settings.requireAdminApproval}
              onChange={(v) => update({ requireAdminApproval: v })}
            />
            <Toggle
              label="Allow teacher self-registration"
              hint="When off, only admins can create teacher accounts."
              checked={settings.allowTeacherRegistration}
              onChange={(v) => update({ allowTeacherRegistration: v })}
            />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Branding</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-medium" htmlFor="primary-color">
              Primary colour (hex, e.g. #4f46e5)
            </label>
            <Input
              id="primary-color"
              value={settings.branding.primaryColor ?? ""}
              maxLength={7}
              placeholder="#4f46e5"
              onChange={(e) =>
                update({
                  branding: { ...settings.branding, primaryColor: e.target.value || undefined },
                })
              }
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium" htmlFor="logo-url">
              Logo URL
            </label>
            <Input
              id="logo-url"
              value={settings.branding.logoUrl ?? ""}
              maxLength={500}
              placeholder="https://…/logo.png"
              onChange={(e) =>
                update({
                  branding: { ...settings.branding, logoUrl: e.target.value || undefined },
                })
              }
            />
          </div>
        </CardContent>
      </Card>

      <Button onClick={() => void save()} disabled={saving}>
        {saving ? "Saving…" : "Save settings"}
      </Button>
      {localOverride && (
        <p className="text-xs text-muted-foreground">
          A local demo override is active in this browser. Other admins and the server
          do not see these values.
        </p>
      )}
    </div>
  );
}
