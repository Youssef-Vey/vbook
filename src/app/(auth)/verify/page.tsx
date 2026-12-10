"use client";

import { Suspense, useEffect, useState, type FormEvent } from "react";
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

const RESEND_COOLDOWN_S = 60;

function VerifyForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [email, setEmail] = useState(searchParams.get("email") ?? "");
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [resendIn, setResendIn] = useState(0);
  const [resending, setResending] = useState(false);

  useEffect(() => {
    if (resendIn <= 0) return;
    const t = setTimeout(() => setResendIn((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [resendIn]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, code }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(
          data?.errorCode === "expired"
            ? "This code has expired. Request a new one below."
            : data?.error ?? "Verification failed. Please try again.",
        );
        return;
      }
      setSuccess("Email verified! Redirecting to login…");
      setTimeout(() => router.push("/login"), 1200);
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  async function resend() {
    if (resendIn > 0 || resending) return;
    setError(null);
    setSuccess(null);
    setResending(true);
    try {
      const res = await fetch("/api/auth/resend-code", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data?.error ?? "Could not resend the code. Please try again later.");
        return;
      }
      if (data?.alreadyVerified) {
        setSuccess("This email is already verified — you can log in.");
        return;
      }
      setSuccess("A new code has been sent to your email.");
      setResendIn(RESEND_COOLDOWN_S);
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setResending(false);
    }
  }

  return (
    <AuthCard
      title="Verify your email"
      description="We sent a 6-digit code to your email. It expires in 5 minutes."
    >
      <form onSubmit={onSubmit} className="space-y-4">
        <FormError message={error} />
        <FormSuccess message={success} />
        <div className="space-y-2">
          <Label htmlFor="email">Email</Label>
          <Input
            id="email"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="code">Verification code</Label>
          <Input
            id="code"
            inputMode="numeric"
            autoComplete="one-time-code"
            required
            maxLength={6}
            pattern="\d{6}"
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
            placeholder="123456"
            className="text-center text-2xl tracking-[0.5em]"
          />
          <p className="text-xs text-muted-foreground">
            Wrong 5 times and the code stops working — request a new one.
          </p>
        </div>
        <Button type="submit" className="w-full" disabled={loading || code.length !== 6}>
          {loading ? "Verifying…" : "Verify"}
        </Button>
        <Button
          type="button"
          variant="outline"
          className="w-full"
          onClick={resend}
          disabled={resendIn > 0 || resending || !email}
        >
          {resending
            ? "Sending…"
            : resendIn > 0
              ? `Resend code in ${resendIn}s`
              : "Resend code"}
        </Button>
      </form>
      <AuthFooter>
        <AuthLink href="/login">Back to login</AuthLink>
      </AuthFooter>
    </AuthCard>
  );
}

export default function VerifyPage() {
  return (
    <Suspense fallback={<AuthCard title="Verify your email">Loading…</AuthCard>}>
      <VerifyForm />
    </Suspense>
  );
}
