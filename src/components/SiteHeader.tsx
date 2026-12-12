import Link from "next/link";
import { Suspense } from "react";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import LanguageSwitch from "./LanguageSwitch";
import ThemeToggle from "./ThemeToggle";
import AccountLink, { AccountLinkPlaceholder } from "./AccountLink";

export default function SiteHeader({ lang, dict }: { lang: Locale; dict: Dictionary }) {
  return (
    <header className="sticky top-0 z-10 border-b border-line bg-paper/95 backdrop-blur">
      <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3">
        <Link href={`/${lang}`} className="flex items-center gap-2">
          <span aria-hidden className="grid h-9 w-9 place-items-center rounded-lg bg-brand text-lg font-bold text-white">
            B
          </span>
          <span className="leading-tight">
            <span className="block font-bold">{dict.brand.name}</span>
            <span className="hidden text-xs text-muted sm:block">{dict.brand.tagline}</span>
          </span>
        </Link>
        <div className="flex items-center gap-1.5 sm:gap-2">
          <ThemeToggle label={dict.nav.theme} lightLabel={dict.nav.light} darkLabel={dict.nav.dark} />
          <LanguageSwitch lang={lang} label={dict.nav.language} />
          <Suspense fallback={<AccountLinkPlaceholder />}>
            <AccountLink lang={lang} dict={dict} />
          </Suspense>
        </div>
      </div>
    </header>
  );
}
