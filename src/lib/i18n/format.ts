import type { Locale } from "./locales";

/**
 * Locale-aware date/time formatting via Intl. Pass the active UI locale
 * (from useLocale() on the client, getLocale() on the server).
 */

const INTL_LOCALE: Record<Locale, string> = {
  ar: "ar",
  fr: "fr",
  en: "en",
};

export function formatDate(
  value: string | Date,
  locale: Locale,
  options: Intl.DateTimeFormatOptions = {
    year: "numeric",
    month: "long",
    day: "numeric",
  }
): string {
  return new Intl.DateTimeFormat(INTL_LOCALE[locale], options).format(
    new Date(value)
  );
}

export function formatDateTime(value: string | Date, locale: Locale): string {
  return new Intl.DateTimeFormat(INTL_LOCALE[locale], {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

export function formatTime(value: string | Date, locale: Locale): string {
  return new Intl.DateTimeFormat(INTL_LOCALE[locale], {
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(value));
}

/**
 * Compact relative time ("5 min ago" / "il y a 5 min" / "قبل ٥ دقائق"),
 * falling back to a short date after a week.
 */
export function formatRelativeTime(
  value: string | Date,
  locale: Locale,
  now: number = Date.now()
): string {
  const then = new Date(value).getTime();
  const diffSeconds = Math.round((then - now) / 1000);
  const abs = Math.abs(diffSeconds);
  const rtf = new Intl.RelativeTimeFormat(INTL_LOCALE[locale], {
    numeric: "auto",
    style: "narrow",
  });
  if (abs < 60) return rtf.format(diffSeconds, "second");
  if (abs < 3600) return rtf.format(Math.round(diffSeconds / 60), "minute");
  if (abs < 86400) return rtf.format(Math.round(diffSeconds / 3600), "hour");
  if (abs < 86400 * 7) {
    return rtf.format(Math.round(diffSeconds / 86400), "day");
  }
  return formatDate(value, locale, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}
