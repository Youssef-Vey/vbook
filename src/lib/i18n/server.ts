import { cookies, headers } from "next/headers";
import { LOCALE_COOKIE, resolveLocale, type Locale } from "./locales";
import { translatorFor, type Translator } from "./dictionaries";

/**
 * Server-side locale for the current request: veebook-locale cookie,
 * else Accept-Language, else English. Reading cookies/headers opts the
 * route into dynamic rendering — the app is already per-user dynamic.
 */
export async function getLocale(): Promise<Locale> {
  const [cookieStore, headerStore] = await Promise.all([cookies(), headers()]);
  return resolveLocale(
    cookieStore.get(LOCALE_COOKIE)?.value,
    headerStore.get("accept-language")
  );
}

export async function getTranslator(): Promise<{
  locale: Locale;
  t: Translator;
}> {
  const locale = await getLocale();
  return { locale, t: translatorFor(locale) };
}
