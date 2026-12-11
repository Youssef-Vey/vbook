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
  FormSuccess,
} from "@/components/auth-form";
import { useLocale } from "@/components/locale-provider";

function ResetForm() {
  const { t } = useLocale();
  const router = useRouter();
  const searchParams = useSearchParams();
  const token = searchParams.get("token") ?? "";
  const email = searchParams.get("email") ?? "";
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, token, password, confirmPassword }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const issues = Array.isArray(data?.issues)
          ? data.issues.map((i: { message: string }) => i.message).join(" ")
          : null;
        const byCode: Record<string, string> = {
          "invalid-token": t("auth.resetInvalid"),
          expired: t("auth.resetExpired"),
        };
        setError(
          (data?.errorCode && byCode[data.errorCode]) ??
            data?.error ??
            issues ??
            t("auth.resetFailed"),
        );
        return;
      }
      setSuccess(t("auth.resetSuccess"));
      setTimeout(() => router.push("/login"), 1200);
    } catch {
      setError(t("common.somethingWrong"));
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthCard
      title={t("auth.resetTitle")}
      description={t("auth.resetDescription")}
    >
      <form onSubmit={onSubmit} className="space-y-4">
        <FormError
          message={error ?? (!token || !email ? t("auth.resetIncomplete") : null)}
        />
        <FormSuccess message={success} />
        <div className="space-y-2">
          <Label htmlFor="password">{t("auth.newPassword")}</Label>
          <Input
            id="password"
            type="password"
            autoComplete="new-password"
            required
            dir="ltr"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="confirmPassword">{t("auth.confirmNewPassword")}</Label>
          <Input
            id="confirmPassword"
            type="password"
            autoComplete="new-password"
            required
            dir="ltr"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
          />
        </div>
        <Button
          type="submit"
          className="w-full"
          disabled={loading || !token || !email}
        >
          {loading ? t("auth.resetting") : t("auth.resetPassword")}
        </Button>
      </form>
      <AuthFooter>
        {t("auth.linkExpired")}{" "}
        <AuthLink href="/forgot-password">{t("auth.requestNewLink")}</AuthLink>
      </AuthFooter>
    </AuthCard>
  );
}

export default function ResetPasswordPage() {
  const { t } = useLocale();
  return (
    <Suspense
      fallback={<AuthCard title={t("auth.resetTitle")}>{t("common.loading")}</AuthCard>}
    >
      <ResetForm />
    </Suspense>
  );
}
