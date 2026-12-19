import Link from "next/link";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";

export default function SiteFooter({ lang, dict }: { lang: Locale; dict: Dictionary }) {
  return (
    <footer className="border-t border-line">
      <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-x-6 gap-y-2 px-4 py-6 text-sm text-muted">
        <span>{dict.brand.name} · {dict.footer.made} · © 2026 {dict.footer.rights}</span>
        <nav className="flex gap-4">
          <Link href={`/${lang}/terms`} className="hover:text-ink hover:underline">{dict.legal.terms.title}</Link>
          <Link href={`/${lang}/privacy`} className="hover:text-ink hover:underline">{dict.legal.privacy.title}</Link>
        </nav>
      </div>
    </footer>
  );
}
