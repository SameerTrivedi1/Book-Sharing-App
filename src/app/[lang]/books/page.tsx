import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { hasLocale, type Locale } from "@/i18n/config";
import { getDictionary, type Dictionary } from "@/i18n/dictionaries";
import { AREAS } from "@/lib/areas";
import { CATEGORIES } from "@/lib/categories";
import { PAGE_SIZE, searchBooks } from "@/lib/book-data";
import { filtersToQuery, readFilters, type BookFilters } from "@/lib/search";
import { fill } from "@/lib/format";
import AutoSubmitSelect from "@/components/AutoSubmitSelect";
import BookCard from "@/components/BookCard";
import { inputClass } from "@/components/forms/Field";
import { quietButtonClass } from "@/components/PageShell";

export default async function BrowsePage({ params, searchParams }: PageProps<"/[lang]/books">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  const dict = await getDictionary(lang);
  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-8">
      <h1 className="text-2xl font-bold">{dict.browse.title}</h1>
      <p className="mt-1 text-muted">{dict.browse.subtitle}</p>
      <Suspense fallback={<p className="mt-6 text-muted">{dict.auth.working}</p>}>
        <BrowseContent lang={lang} dict={dict} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function BrowseContent({ lang, dict, searchParams }: {
  lang: Locale;
  dict: Dictionary;
  searchParams: PageProps<"/[lang]/books">["searchParams"];
}) {
  const filters = readFilters(await searchParams);
  const { books, total } = await searchBooks(filters);
  const t = dict.browse;
  const filtered = !!(filters.q || filters.category || filters.area);
  const href = (f: Partial<BookFilters>) => `/${lang}/books${filtersToQuery(f)}`;
  const hasMore = filters.page * PAGE_SIZE < total;

  return (
    <>
      {/* key: Next.js reuses the form between searches, so reset it to the new filters. */}
      <form key={filtersToQuery(filters)} action={`/${lang}/books`} role="search"
        className="mt-6 grid gap-3 rounded-xl border border-line bg-surface p-4 sm:grid-cols-[1fr_auto_auto_auto]">
        <input name="q" type="search" defaultValue={filters.q} aria-label={t.searchLabel} placeholder={t.searchPlaceholder}
          className={inputClass} />
        <AutoSubmitSelect name="category" defaultValue={filters.category ?? ""} aria-label={t.category} className={inputClass}>
          <option value="">{t.allCategories}</option>
          {CATEGORIES.map(([key, icon]) => (
            <option key={key} value={key}>{icon} {dict.categories[key]}</option>
          ))}
        </AutoSubmitSelect>
        <AutoSubmitSelect name="area" defaultValue={filters.area ?? ""} aria-label={t.area} className={inputClass}>
          <option value="">{t.allAreas}</option>
          {AREAS.map((area) => (
            <option key={area} value={area}>{dict.areas[area]}</option>
          ))}
        </AutoSubmitSelect>
        <button type="submit" className="rounded-lg bg-brand px-5 py-2.5 font-semibold text-white">{t.search}</button>
      </form>

      <div className="mt-4 flex items-center justify-between gap-3 text-sm text-muted">
        <p role="status">{total === 1 ? t.countOne : fill(t.count, { count: total })}</p>
        {filtered ? <Link href={href({})} className="font-medium text-brand-text hover:underline">{t.clear}</Link> : null}
      </div>

      {books.length === 0 ? (
        <p className="mt-4 rounded-xl border border-dashed border-line px-4 py-12 text-center text-muted">
          {filtered ? t.empty : t.emptyAll}
        </p>
      ) : (
        <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
          {books.map((book) => (
            <li key={book.id}><BookCard book={book} lang={lang} dict={dict} /></li>
          ))}
        </ul>
      )}

      {filters.page > 1 || hasMore ? (
        <nav className="mt-6 flex justify-center gap-3">
          {filters.page > 1 ? <Link href={href({ ...filters, page: filters.page - 1 })} className={quietButtonClass}>{t.previous}</Link> : null}
          {hasMore ? <Link href={href({ ...filters, page: filters.page + 1 })} className={quietButtonClass}>{t.more}</Link> : null}
        </nav>
      ) : null}
    </>
  );
}
