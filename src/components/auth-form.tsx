"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";

/** Centered card shell shared by the auth pages (login / register / …). */
export function AuthCard({
  title,
  description,
  children,
  className,
}: {
  title: string;
  description?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <Card className={cn("animate-rise-in w-full max-w-md overflow-hidden shadow-lift dark:shadow-none", className)}>
      <div className="brand-hairline h-1" aria-hidden />
      <CardHeader className="pt-8 text-center">
        <CardTitle className="text-2xl font-extrabold tracking-tight">{title}</CardTitle>
        {description ? <CardDescription>{description}</CardDescription> : null}
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}

/** Error banner shown above auth forms. */
export function FormError({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <p
      role="alert"
      className="rounded-2xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm font-medium text-destructive"
    >
      {message}
    </p>
  );
}

/** Success banner shown above auth forms. */
export function FormSuccess({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <p
      role="status"
      className="rounded-2xl border border-emerald-600/40 bg-emerald-600/10 px-4 py-3 text-sm font-medium text-emerald-700 dark:text-emerald-400"
    >
      {message}
    </p>
  );
}

/** Small label + hint row used under auth links. */
export function AuthFooter({ children }: { children: ReactNode }) {
  return <p className="mt-4 text-center text-sm text-muted-foreground">{children}</p>;
}

export function AuthLink({
  href,
  children,
}: {
  href: string;
  children: ReactNode;
}) {
  return (
    <Link href={href} className="font-bold text-primary underline-offset-4 hover:underline">
      {children}
    </Link>
  );
}
