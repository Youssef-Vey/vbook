"use client";

/** Small shared helpers for the admin client pages. */

import { useLocale } from "@/components/locale-provider";
import { translatorFor } from "@/lib/i18n/dictionaries";
import { formatDate, formatDateTime } from "@/lib/i18n/format";
import { isLocale, LOCALE_COOKIE, type Locale } from "@/lib/i18n/locales";

export function fmtDateTime(
  iso: string | null | undefined,
  locale: Locale = "en"
): string {
  if (!iso) return "—";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "—" : formatDateTime(d, locale);
}

export function fmtDate(
  iso: string | null | undefined,
  locale: Locale = "en"
): string {
  if (!iso) return "—";
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? "—"
    : formatDate(d, locale, { year: "numeric", month: "numeric", day: "numeric" });
}

/** Translator for non-component code (api fallbacks), from the locale cookie. */
function cookieTranslator() {
  const match =
    typeof document === "undefined"
      ? null
      : document.cookie.match(new RegExp(`(?:^|; )${LOCALE_COOKIE}=([^;]*)`));
  const value = match?.[1];
  return translatorFor(isLocale(value) ? value : "en");
}

export interface ApiResult<T> {
  ok: boolean;
  data: T | null;
  error: string | null;
}

/** fetch JSON; returns { ok, data, error } — never throws on HTTP errors. */
export async function api<T>(
  path: string,
  init?: RequestInit
): Promise<ApiResult<T>> {
  try {
    const res = await fetch(path, {
      ...init,
      headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
    });
    const data = (await res.json().catch(() => null)) as T | null;
    if (!res.ok) {
      const message =
        (data as { error?: string } | null)?.error ??
        cookieTranslator()("admin.requestFailed", { status: res.status });
      return { ok: false, data: null, error: message };
    }
    return { ok: true, data, error: null };
  } catch (error) {
    return {
      ok: false,
      data: null,
      error:
        error instanceof Error
          ? error.message
          : cookieTranslator()("admin.networkError"),
    };
  }
}

export function ErrorBox({ error }: { error: string | null }) {
  if (!error) return null;
  return (
    <div
      role="alert"
      className="mb-4 rounded-md border border-destructive/50 bg-destructive/10 px-4 py-3 text-sm text-destructive"
    >
      {error}
    </div>
  );
}

export function Loading({ label }: { label?: string }) {
  const { t } = useLocale();
  return (
    <p className="py-8 text-center text-sm text-muted-foreground">
      {label ?? t("common.loading")}
    </p>
  );
}

export function Pagination({
  page,
  totalPages,
  onPage,
}: {
  page: number;
  totalPages: number;
  onPage: (page: number) => void;
}) {
  const { t } = useLocale();
  return (
    <div className="mt-4 flex items-center justify-between text-sm">
      <span className="text-muted-foreground">
        {t("admin.pageOf", { page, totalPages })}
      </span>
      <div className="flex gap-2">
        <button
          type="button"
          disabled={page <= 1}
          onClick={() => onPage(page - 1)}
          className="rounded-md border px-3 py-1.5 disabled:opacity-50"
        >
          {t("admin.previous")}
        </button>
        <button
          type="button"
          disabled={page >= totalPages}
          onClick={() => onPage(page + 1)}
          className="rounded-md border px-3 py-1.5 disabled:opacity-50"
        >
          {t("admin.next")}
        </button>
      </div>
    </div>
  );
}
