// The languages the app supports. "en" = English, "hi" = Hindi.
export const locales = ["en", "hi"] as const;
export type Locale = (typeof locales)[number];
export const defaultLocale: Locale = "en";

// Name of the cookie that remembers the visitor's language choice.
export const LOCALE_COOKIE = "NEXT_LOCALE";

export function hasLocale(value: string): value is Locale {
  return (locales as readonly string[]).includes(value);
}

/**
 * Picks a language for a first-time visitor.
 * Order: saved cookie, then the browser's language list, then English.
 */
export function pickLocale(
  cookieValue: string | undefined,
  acceptLanguage: string | null,
): Locale {
  if (cookieValue && hasLocale(cookieValue)) return cookieValue;
  if (acceptLanguage) {
    const preferred = acceptLanguage
      .split(",")
      .map((part) => {
        const [tag, q] = part.trim().split(";q=");
        return { lang: tag.toLowerCase().split("-")[0], q: q ? Number(q) : 1 };
      })
      .sort((a, b) => b.q - a.q);
    for (const { lang } of preferred) {
      if (hasLocale(lang)) return lang;
    }
  }
  return defaultLocale;
}
