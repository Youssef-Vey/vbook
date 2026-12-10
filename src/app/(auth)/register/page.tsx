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

export default function RegisterPage() {
  const [form, setForm] = useState({
    name: "",
    username: "",
    email: "",
    password: "",
    confirmPassword: "",
    schoolId: "",
    className: "",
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
        body: JSON.stringify({
          ...form,
          schoolId: form.schoolId || undefined,
          className: form.className || undefined,
          department: form.department || undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const issues = Array.isArray(data?.issues)
          ? data.issues.map((i: { message: string }) => i.message).join(" ")
          : null;
        setError(data?.error ?? issues ?? "Registration failed. Please try again.");
        return;
      }
      setRegisteredEmail(data.email ?? form.email);
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  if (registeredEmail) {
    return (
      <AuthCard
        title="Account created — waiting for approval"
        description={`Thanks for signing up with ${registeredEmail}.`}
      >
        <p className="text-sm text-muted-foreground">
          Your account is pending: an admin needs to approve it before you
          can log in. Please check back later — you&apos;ll be able to sign
          in as soon as an admin approves your account.
        </p>
        <AuthFooter>
          <AuthLink href="/login">Back to log in</AuthLink>
        </AuthFooter>
      </AuthCard>
    );
  }

  return (
    <AuthCard
      title="Create your VBook account"
      description="Join your school community — it takes a minute."
    >
      <form onSubmit={onSubmit} className="space-y-4">
        <FormError message={error} />
        <div className="space-y-2">
          <Label htmlFor="name">Full name</Label>
          <Input
            id="name"
            autoComplete="name"
            required
            value={form.name}
            onChange={(e) => set("name", e.target.value)}
            placeholder="Jane Doe"
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="username">Username</Label>
          <Input
            id="username"
            autoComplete="username"
            required
            value={form.username}
            onChange={(e) => set("username", e.target.value)}
            placeholder="janedoe (letters, numbers, _)"
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="email">Email</Label>
          <Input
            id="email"
            type="email"
            autoComplete="email"
            required
            value={form.email}
            onChange={(e) => set("email", e.target.value)}
            placeholder="you@school.edu"
          />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="password">Password</Label>
            <Input
              id="password"
              type="password"
              autoComplete="new-password"
              required
              value={form.password}
              onChange={(e) => set("password", e.target.value)}
              placeholder="Min. 8 chars, letter + number"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="confirmPassword">Confirm password</Label>
            <Input
              id="confirmPassword"
              type="password"
              autoComplete="new-password"
              required
              value={form.confirmPassword}
              onChange={(e) => set("confirmPassword", e.target.value)}
            />
          </div>
        </div>
        <div className="space-y-2">
          <Label htmlFor="role">I am a…</Label>
          <select
            id="role"
            value={form.role}
            onChange={(e) => set("role", e.target.value)}
            className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <option value="STUDENT">Student</option>
            <option value="TEACHER">Teacher</option>
            <option value="STAFF">Staff</option>
          </select>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="className">Class (optional)</Label>
            <Input
              id="className"
              value={form.className}
              onChange={(e) => set("className", e.target.value)}
              placeholder="e.g. 10B"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="department">Department (optional)</Label>
            <Input
              id="department"
              value={form.department}
              onChange={(e) => set("department", e.target.value)}
              placeholder="e.g. Science"
            />
          </div>
        </div>
        <div className="space-y-2">
          <Label htmlFor="schoolId">School ID (optional)</Label>
          <Input
            id="schoolId"
            value={form.schoolId}
            onChange={(e) => set("schoolId", e.target.value)}
            placeholder="Your student / staff number"
          />
        </div>
        <Button type="submit" className="w-full" disabled={loading}>
          {loading ? "Creating account…" : "Create account"}
        </Button>
      </form>
      <AuthFooter>
        Already have an account? <AuthLink href="/login">Log in</AuthLink>
      </AuthFooter>
    </AuthCard>
  );
}
