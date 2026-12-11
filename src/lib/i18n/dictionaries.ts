/**
 * Merged UI dictionaries. Each fragment in ./dict exports en/fr/ar with
 * identical keys; en is the source of truth for the key set. Keys are
 * flat dotted strings prefixed by surface, e.g. "games.createRoom".
 * Values may contain {name} placeholders filled by the translator.
 */

import type { Locale } from "./locales";
import * as common from "./dict/common";
import * as landing from "./dict/landing";
import * as auth from "./dict/auth";
import * as nav from "./dict/nav";
import * as feed from "./dict/feed";
import * as profile from "./dict/profile";
import * as friends from "./dict/friends";
import * as groups from "./dict/groups";
import * as messages from "./dict/messages";
import * as notifications from "./dict/notifications";
import * as search from "./dict/search";
import * as settings from "./dict/settings";
import * as games from "./dict/games";
import * as marketplace from "./dict/marketplace";
import * as admin from "./dict/admin";

export const DICT_FRAGMENTS = {
  common,
  landing,
  auth,
  nav,
  feed,
  profile,
  friends,
  groups,
  messages,
  notifications,
  search,
  settings,
  games,
  marketplace,
  admin,
} as const;

const en = {
  ...common.en,
  ...landing.en,
  ...auth.en,
  ...nav.en,
  ...feed.en,
  ...profile.en,
  ...friends.en,
  ...groups.en,
  ...messages.en,
  ...notifications.en,
  ...search.en,
  ...settings.en,
  ...games.en,
  ...marketplace.en,
  ...admin.en,
};

export type TranslationKey = keyof typeof en;

const fr: Record<TranslationKey, string> = {
  ...common.fr,
  ...landing.fr,
  ...auth.fr,
  ...nav.fr,
  ...feed.fr,
  ...profile.fr,
  ...friends.fr,
  ...groups.fr,
  ...messages.fr,
  ...notifications.fr,
  ...search.fr,
  ...settings.fr,
  ...games.fr,
  ...marketplace.fr,
  ...admin.fr,
};

const ar: Record<TranslationKey, string> = {
  ...common.ar,
  ...landing.ar,
  ...auth.ar,
  ...nav.ar,
  ...feed.ar,
  ...profile.ar,
  ...friends.ar,
  ...groups.ar,
  ...messages.ar,
  ...notifications.ar,
  ...search.ar,
  ...settings.ar,
  ...games.ar,
  ...marketplace.ar,
  ...admin.ar,
};

export const DICTIONARIES: Record<Locale, Record<TranslationKey, string>> = {
  en,
  fr,
  ar,
};

export type TranslateVars = Record<string, string | number>;
export type Translator = (key: TranslationKey, vars?: TranslateVars) => string;

/** Build a t() for one locale. Falls back to English, then the key. */
export function translatorFor(locale: Locale): Translator {
  const dict = DICTIONARIES[locale];
  return (key, vars) => {
    let text: string = dict[key] ?? en[key] ?? key;
    if (vars) {
      for (const [name, value] of Object.entries(vars)) {
        text = text.replaceAll(`{${name}}`, String(value));
      }
    }
    return text;
  };
}
