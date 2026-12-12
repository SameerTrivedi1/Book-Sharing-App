"use client";

import { useEffect } from "react";
import { LOCALE_COOKIE, type Locale } from "@/i18n/config";

/**
 * Saves the language of the page the visitor is actually looking at, so the
 * next visit to the bare address opens in the same language. Done in the
 * browser because the app also loads pages ahead of time in the background,
 * and those background loads must not change the choice.
 */
export default function RememberLanguage({ lang }: { lang: Locale }) {
  useEffect(() => {
    document.cookie = `${LOCALE_COOKIE}=${lang}; path=/; max-age=31536000; samesite=lax`;
  }, [lang]);
  return null;
}
