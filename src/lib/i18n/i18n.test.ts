import { describe, expect, it } from "vitest";
import { DICT_FRAGMENTS, translatorFor } from "./dictionaries";
import { resolveLocale } from "./locales";

describe("dictionary key parity", () => {
  for (const [name, fragment] of Object.entries(DICT_FRAGMENTS)) {
    it(`${name}: fr and ar have exactly the en keys`, () => {
      const enKeys = Object.keys(fragment.en).sort();
      expect(Object.keys(fragment.fr).sort()).toEqual(enKeys);
      expect(Object.keys(fragment.ar).sort()).toEqual(enKeys);
    });

    it(`${name}: no empty translations`, () => {
      for (const dict of [fragment.en, fragment.fr, fragment.ar]) {
        for (const [key, value] of Object.entries(
          dict as Record<string, string>
        )) {
          expect(value.trim(), `${name}:${key}`).not.toBe("");
        }
      }
    });
  }

  it("placeholders match across locales", () => {
    const placeholders = (text: string) =>
      [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
    for (const fragment of Object.values(DICT_FRAGMENTS)) {
      for (const key of Object.keys(fragment.en)) {
        const expected = placeholders(
          fragment.en[key as keyof typeof fragment.en]
        );
        expect(
          placeholders(fragment.fr[key as keyof typeof fragment.fr]),
          `fr ${key}`
        ).toEqual(expected);
        expect(
          placeholders(fragment.ar[key as keyof typeof fragment.ar]),
          `ar ${key}`
        ).toEqual(expected);
      }
    }
  });
});

describe("resolveLocale", () => {
  it("cookie choice wins over Accept-Language", () => {
    expect(resolveLocale("ar", "fr-FR,fr;q=0.9")).toBe("ar");
    expect(resolveLocale("fr", "en-US")).toBe("fr");
    expect(resolveLocale("en", "ar-MA")).toBe("en");
  });

  it("falls back to Accept-Language without a cookie", () => {
    expect(resolveLocale(null, "ar-MA,ar;q=0.9,en;q=0.8")).toBe("ar");
    expect(resolveLocale(undefined, "fr-FR,fr;q=0.9")).toBe("fr");
    expect(resolveLocale("", "en-GB,en;q=0.9")).toBe("en");
    expect(resolveLocale(null, "de-DE,fr;q=0.8")).toBe("fr");
  });

  it("defaults to English", () => {
    expect(resolveLocale(null, null)).toBe("en");
    expect(resolveLocale("xx", "de-DE")).toBe("en");
    expect(resolveLocale(null, "")).toBe("en");
  });
});

describe("translatorFor", () => {
  it("translates and interpolates", () => {
    expect(translatorFor("en")("common.points", { count: 5 })).toBe("5 pts");
    expect(translatorFor("fr")("common.home")).toBe("Accueil");
    expect(translatorFor("ar")("common.home")).toBe("الرئيسية");
  });
});
