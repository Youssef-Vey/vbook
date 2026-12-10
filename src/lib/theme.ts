/**
 * Light/dark theme helpers.
 *
 * The theme is a `dark` class on <html> (Tailwind `darkMode: "class"`),
 * persisted in localStorage under THEME_KEY. All functions are safe to
 * call during SSR — they no-op when `document`/`localStorage` are absent.
 * A small inline script in the root layout applies the stored theme
 * before first paint so the page never flashes the wrong theme.
 */

export const THEME_KEY = "vbook-theme";

export type Theme = "light" | "dark";

export function getStoredTheme(): Theme {
  try {
    return window.localStorage.getItem(THEME_KEY) === "dark" ? "dark" : "light";
  } catch {
    return "light";
  }
}

export function applyTheme(theme: Theme): void {
  try {
    document.documentElement.classList.toggle("dark", theme === "dark");
    window.localStorage.setItem(THEME_KEY, theme);
  } catch {
    // Theme is a nicety; a blocked localStorage must never break the app.
  }
}

/** Flip the current theme and return the new one. */
export function toggleTheme(): Theme {
  const next: Theme =
    document.documentElement.classList.contains("dark") ? "light" : "dark";
  applyTheme(next);
  return next;
}

/**
 * Inline script (stringified) for the root layout <head>: applies the
 * stored theme before React hydrates. Keep in sync with THEME_KEY.
 */
export const THEME_INIT_SCRIPT = `(function(){try{var t=localStorage.getItem("vbook-theme");if(t==="dark"){document.documentElement.classList.add("dark")}else{document.documentElement.classList.remove("dark")}}catch(e){}})();`;
