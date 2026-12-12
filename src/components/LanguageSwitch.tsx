"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { LOCALE_COOKIE, type Locale } from "@/i18n/config";

const LABELS: Record<Locale, string> = { en: "English", hi: "हिंदी" };

/** Two buttons, English and हिंदी. The current language is highlighted. */
export default function LanguageSwitch({
  lang,
  label,
}: {
  lang: Locale;
  label: string;
}) {
  const pathname = usePathname() ?? `/${lang}`;

  function hrefFor(target: Locale) {
    const parts = pathname.split("/");
    parts[1] = target;
    return parts.join("/") || `/${target}`;
  }

  return (
    <nav aria-label={label} className="flex rounded-full border border-line bg-surface p-0.5 text-sm">
      {(Object.keys(LABELS) as Locale[]).map((target) => {
        const active = target === lang;
        return (
          <Link
            key={target}
            href={hrefFor(target)}
            hrefLang={target}
            onClick={() => {
              // Save the choice straight away, before the new page has loaded.
              document.cookie = `${LOCALE_COOKIE}=${target}; path=/; max-age=31536000; samesite=lax`;
            }}
            aria-current={active ? "true" : undefined}
            className={
              "rounded-full px-3 py-1.5 font-medium transition-colors " +
              (active ? "bg-brand text-white" : "text-muted hover:text-ink")
            }
          >
            {LABELS[target]}
          </Link>
        );
      })}
    </nav>
  );
}
