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
        <Link href={`/${lang}`} className="flex items-center gap-2" aria-label={dict.brand.name}>
          <span aria-hidden className="grid h-9 w-9 place-items-center rounded-lg bg-brand text-lg font-bold text-white">
            B
          </span>
          <span className="hidden leading-tight min-[440px]:block">
            <span className="block font-bold">{dict.brand.name}</span>
            <span className="hidden text-xs text-muted sm:block">{dict.brand.tagline}</span>
          </span>
        </Link>
        <div className="flex items-center gap-1.5 sm:gap-2">
          {/* These read the page address, which pages like a book's own page only know when
              someone visits; the placeholders keep the header steady until then. */}
          <Suspense fallback={<span aria-hidden className="block h-9 w-[74px] rounded-full border border-line" />}>
            <ThemeToggle label={dict.nav.theme} lightLabel={dict.nav.light} darkLabel={dict.nav.dark} />
          </Suspense>
          <Suspense fallback={<span aria-hidden className="block h-9 w-[118px] rounded-full border border-line" />}>
            <LanguageSwitch lang={lang} label={dict.nav.language} />
          </Suspense>
          <Suspense fallback={<AccountLinkPlaceholder />}>
            <AccountLink lang={lang} dict={dict} />
          </Suspense>
        </div>
      </div>
    </header>
  );
}
