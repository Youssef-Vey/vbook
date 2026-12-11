"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  AuthCard,
  AuthFooter,
  AuthLink,
  FormError,
} from "@/components/auth-form";
import { useLocale } from "@/components/locale-provider";

export default function RegisterPage() {
  const { t } = useLocale();
  const [form, setForm] = useState({
    name: "",
    username: "",
    email: "",
    password: "",
    confirmPassword: "",
    department: "",
    role: "STUDENT",
  });
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  // Set on success: no email verification any more — the account waits
  // for an admin to approve it, so we show a pending screen instead of
  // sending the user to a verify page.
  const [registeredEmail, setRegisteredEmail] = useState<string | null>(null);

  function set<K extends keyof typeof form>(key: K, value: (typeof form)[K]) {
    setForm((f) => ({ ...f, [key]: value }));
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const issues = Array.isArray(data?.issues)
          ? data.issues.map((i: { message: string }) => i.message).join(" ")
          : null;
        const byCode: Record<string, string> = {
          "email-exists": t("auth.emailExists"),
          "username-exists": t("auth.usernameExists"),
        };
        setError(
          (data?.errorCode && byCode[data.errorCode]) ??
            data?.error ??
            issues ??
            t("auth.registrationFailed"),
        );
        return;
      }
      setRegisteredEmail(data.email ?? form.email);
    } catch {
      setError(t("common.somethingWrong"));
    } finally {
      setLoading(false);
    }
  }

  if (registeredEmail) {
    return (
      <AuthCard
        title={t("auth.pendingTitle")}
        description={t("auth.pendingThanks", { email: registeredEmail })}
      >
        <p className="text-sm text-muted-foreground">
          {t("auth.pendingBody")}
        </p>
        <AuthFooter>
          <AuthLink href="/login">{t("auth.backToLogin")}</AuthLink>
        </AuthFooter>
      </AuthCard>
    );
  }

  return (
    <AuthCard
      title={t("auth.registerTitle")}
      description={t("auth.registerDescription")}
    >
      <form onSubmit={onSubmit} className="space-y-4">
        <FormError message={error} />
        <div className="space-y-2">
          <Label htmlFor="name">{t("auth.fullName")}</Label>
          <Input
            id="name"
            autoComplete="name"
            required
            value={form.name}
            onChange={(e) => set("name", e.target.value)}
            placeholder={t("auth.fullNamePlaceholder")}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="username">{t("auth.username")}</Label>
          <Input
            id="username"
            autoComplete="username"
            required
            dir="ltr"
            value={form.username}
            onChange={(e) => set("username", e.target.value)}
            placeholder={t("auth.usernamePlaceholder")}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="email">{t("auth.email")}</Label>
          <Input
            id="email"
            type="email"
            autoComplete="email"
            required
            dir="ltr"
            value={form.email}
            onChange={(e) => set("email", e.target.value)}
            placeholder={t("auth.emailPlaceholder")}
          />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="password">{t("auth.password")}</Label>
            <Input
              id="password"
              type="password"
              autoComplete="new-password"
              required
              dir="ltr"
              value={form.password}
              onChange={(e) => set("password", e.target.value)}
              placeholder={t("auth.passwordPlaceholder")}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="confirmPassword">{t("auth.confirmPassword")}</Label>
            <Input
              id="confirmPassword"
              type="password"
              autoComplete="new-password"
              required
              dir="ltr"
              value={form.confirmPassword}
              onChange={(e) => set("confirmPassword", e.target.value)}
            />
          </div>
        </div>
        <div className="space-y-2">
          <Label htmlFor="role">{t("auth.iAmA")}</Label>
          <select
            id="role"
            value={form.role}
            onChange={(e) => set("role", e.target.value)}
            className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <option value="STUDENT">{t("auth.roleStudent")}</option>
            <option value="TEACHER">{t("auth.roleTeacher")}</option>
            <option value="STAFF">{t("auth.roleStaff")}</option>
          </select>
        </div>
        <div className="space-y-2">
          <Label htmlFor="department">{t("auth.branch")}</Label>
          <Input
            id="department"
            required
            value={form.department}
            onChange={(e) => set("department", e.target.value)}
            placeholder={t("auth.branchPlaceholder")}
          />
        </div>
        <Button type="submit" className="w-full" disabled={loading}>
          {loading ? t("auth.creatingAccount") : t("auth.createAccount")}
        </Button>
      </form>
      <AuthFooter>
        {t("auth.alreadyHaveAccount")} <AuthLink href="/login">{t("common.logIn")}</AuthLink>
      </AuthFooter>
    </AuthCard>
  );
}
