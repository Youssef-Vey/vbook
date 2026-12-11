/**
 * Site-wide locales. The UI language is chosen with the globe picker and
 * stored in a cookie — no URL locale prefixes, so every existing link
 * keeps working.
 */

export type Locale = "ar" | "fr" | "en";

export const LOCALES: { code: Locale; label: string; englishName: string }[] = [
  { code: "ar", label: "العربية", englishName: "Arabic" },
  { code: "fr", label: "Français", englishName: "French" },
  { code: "en", label: "English", englishName: "English" },
];

export const DEFAULT_LOCALE: Locale = "en";

export const LOCALE_COOKIE = "veebook-locale";

export function isLocale(value: unknown): value is Locale {
  return value === "ar" || value === "fr" || value === "en";
}

export function localeDir(locale: Locale): "rtl" | "ltr" {
  return locale === "ar" ? "rtl" : "ltr";
}

/**
 * Pick the active locale: explicit cookie choice wins, otherwise the
 * first supported language in Accept-Language, otherwise English.
 */
export function resolveLocale(
  cookieValue: string | null | undefined,
  acceptLanguage: string | null | undefined
): Locale {
  if (isLocale(cookieValue)) return cookieValue;
  if (acceptLanguage) {
    for (const part of acceptLanguage.split(",")) {
      const tag = part.split(";")[0]?.trim().toLowerCase();
      if (!tag) continue;
      const primary = tag.split("-")[0];
      if (isLocale(primary)) return primary;
    }
  }
  return DEFAULT_LOCALE;
}
