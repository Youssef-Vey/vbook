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

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const next = searchParams.get("next") || "/home";
  const authError = searchParams.get("error");

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(
    authError ? "Login failed. Please try again." : null,
  );
  const [needsVerification, setNeedsVerification] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setNeedsVerification(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (data?.errorCode === "EMAIL_NOT_VERIFIED") {
          setNeedsVerification(email);
          setError("Please verify your email before logging in.");
        } else {
          setError(data?.error ?? "Login failed. Please try again.");
        }
        return;
      }
      router.push(next);
      router.refresh();
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthCard
      title="Log in to VBook"
      description="Welcome back — connect with your classmates."
    >
      <form onSubmit={onSubmit} className="space-y-4">
        <FormError message={error} />
        {needsVerification ? (
          <p className="rounded-md border px-3 py-2 text-sm">
            Didn&apos;t get a code?{" "}
            <AuthLink
              href={`/verify?email=${encodeURIComponent(needsVerification)}`}
            >
              Verify your email
            </AuthLink>
          </p>
        ) : null}
        <div className="space-y-2">
          <Label htmlFor="email">Email</Label>
          <Input
            id="email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@school.edu"
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="password">Password</Label>
          <Input
            id="password"
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </div>
        <Button type="submit" className="w-full" disabled={loading}>
          {loading ? "Logging in…" : "Log in"}
        </Button>
      </form>
      <AuthFooter>
        <AuthLink href="/forgot-password">Forgot your password?</AuthLink>
        <br />
        Don&apos;t have an account? <AuthLink href="/register">Sign up</AuthLink>
      </AuthFooter>
    </AuthCard>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<AuthCard title="Log in to VBook">Loading…</AuthCard>}>
      <LoginForm />
    </Suspense>
  );
}
