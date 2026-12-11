"use client";

import { Suspense, useState, type FormEvent } from "react";
import { useRouter, useSearchParams } from "next/navigation";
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

function LoginForm() {
  const { t } = useLocale();
  const router = useRouter();
  const searchParams = useSearchParams();
  const next = searchParams.get("next") || "/home";
  const authError = searchParams.get("error");

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        // Known server error codes map to translated messages (e.g. a
        // PENDING account waiting for admin approval); anything else
        // falls back to the raw server message, then a generic one.
        const byCode: Record<string, string> = {
          ACCOUNT_PENDING: t("auth.accountPending"),
          ACCOUNT_SUSPENDED: t("auth.accountSuspended"),
          ACCOUNT_BANNED: t("auth.accountBanned"),
          INVALID_CREDENTIALS: t("auth.invalidCredentials"),
          LOGIN_LOCKED: t("auth.loginLocked"),
          "login-locked": t("auth.loginLocked"),
        };
        setError(
          (data?.errorCode && byCode[data.errorCode]) ??
            data?.error ??
            t("auth.loginFailed"),
        );
        return;
      }
      router.push(next);
      router.refresh();
    } catch {
      setError(t("common.somethingWrong"));
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthCard title={t("auth.loginTitle")} description={t("auth.loginDescription")}>
      <form onSubmit={onSubmit} className="space-y-4">
        <FormError
          message={error ?? (authError ? t("auth.loginFailed") : null)}
        />
        <div className="space-y-2">
          <Label htmlFor="email">{t("auth.email")}</Label>
          <Input
            id="email"
            type="email"
            autoComplete="email"
            required
            dir="ltr"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder={t("auth.emailPlaceholder")}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="password">{t("auth.password")}</Label>
          <Input
            id="password"
            type="password"
            autoComplete="current-password"
            required
            dir="ltr"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </div>
        <Button type="submit" className="w-full" disabled={loading}>
          {loading ? t("auth.loggingIn") : t("common.logIn")}
        </Button>
      </form>
      <AuthFooter>
        <AuthLink href="/forgot-password">{t("auth.forgotPassword")}</AuthLink>
        <br />
        {t("auth.noAccount")} <AuthLink href="/register">{t("common.signUp")}</AuthLink>
      </AuthFooter>
    </AuthCard>
  );
}

export default function LoginPage() {
  const { t } = useLocale();
  return (
    <Suspense
      fallback={<AuthCard title={t("auth.loginTitle")}>{t("common.loading")}</AuthCard>}
    >
      <LoginForm />
    </Suspense>
  );
}
