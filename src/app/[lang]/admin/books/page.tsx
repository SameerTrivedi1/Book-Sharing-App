import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { hasLocale, type Locale } from "@/i18n/config";
import { getDictionary, type Dictionary } from "@/i18n/dictionaries";
import { getCurrentProfile } from "@/lib/auth";
import { getPendingBooks, photoUrl } from "@/lib/book-data";
import { isArea } from "@/lib/areas";
import { fill } from "@/lib/format";
import { reviewBook } from "@/app/actions/books";
import BookSummary from "@/components/BookSummary";
import FormMessage from "@/components/forms/FormMessage";
import { inputClass } from "@/components/forms/Field";
import PageShell from "@/components/PageShell";

export default async function AdminBooksPage({ params, searchParams }: PageProps<"/[lang]/admin/books">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  const dict = await getDictionary(lang);
  return (
    <PageShell title={dict.books.adminTitle} subtitle={dict.books.adminSubtitle}>
      <Suspense fallback={<p className="text-muted">{dict.auth.working}</p>}>
        <AdminBooksContent lang={lang} dict={dict} searchParams={searchParams} />
      </Suspense>
    </PageShell>
  );
}

async function AdminBooksContent({ lang, dict, searchParams }: {
  lang: Locale;
  dict: Dictionary;
  searchParams: PageProps<"/[lang]/admin/books">["searchParams"];
}) {
  const profile = await getCurrentProfile();
  if (!profile) redirect(`/${lang}/login?next=/${lang}/admin/books`);
  if (!profile.is_admin) notFound();

  const [books, query] = await Promise.all([getPendingBooks(), searchParams]);
  const t = dict.books;
  const notice = query.approved
    ? { kind: "success" as const, text: t.approvedNote }
    : query.rejected
      ? { kind: "success" as const, text: t.rejectedNote }
      : query.failed
        ? { kind: "error" as const, text: t.failedNote }
        : null;

  return (
    <div className="space-y-4">
      {notice ? <FormMessage kind={notice.kind}>{notice.text}</FormMessage> : null}
      {books.length === 0 ? (
        <p className="rounded-xl border border-dashed border-line px-4 py-10 text-center text-muted">{t.adminEmpty}</p>
      ) : (
        <ul className="space-y-4">
          {books.map((book) => (
            <li key={book.id} className="rounded-xl border border-line bg-surface p-4" data-testid="pending-book">
              <BookSummary book={book} dict={dict} showStatus={false} />
              {book.owner ? (
                <p className="mt-2 text-sm text-muted">
                  {book.owner.area && isArea(book.owner.area)
                    ? fill(t.listedBy, { name: book.owner.full_name, area: dict.areas[book.owner.area] })
                    : fill(t.listedByNoArea, { name: book.owner.full_name })}
                  {book.owner.phone ? ` · ${book.owner.phone}` : ""}
                </p>
              ) : null}
              {book.photos.length > 1 ? (
                <div className="mt-3 flex gap-2 overflow-x-auto">
                  {book.photos.map((path) => (
                    <a key={path} href={photoUrl(path)} target="_blank" rel="noreferrer" className="shrink-0">
                      {/* eslint-disable-next-line @next/next/no-img-element -- photos come straight from storage */}
                      <img src={photoUrl(path)} alt="" loading="lazy" className="h-24 w-18 rounded-md border border-line object-cover" />
                    </a>
                  ))}
                </div>
              ) : null}
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <form action={reviewBook}>
                  <input type="hidden" name="lang" value={lang} />
                  <input type="hidden" name="id" value={book.id} />
                  <input type="hidden" name="decision" value="approve" />
                  <button type="submit" className="w-full rounded-lg bg-leaf px-5 py-2.5 font-semibold text-white">{t.approve}</button>
                </form>
                {/* The reason box only opens after choosing Reject, so it's clear what it's for. */}
                <details className="group sm:contents">
                  <summary className="cursor-pointer list-none rounded-lg border border-red-600 px-5 py-2.5 text-center font-semibold text-red-700 dark:text-red-300 [&::-webkit-details-marker]:hidden group-open:hidden">{t.reject}</summary>
                  <form action={reviewBook} className="mt-3 space-y-2 sm:col-span-2 sm:mt-0">
                    <input type="hidden" name="lang" value={lang} />
                    <input type="hidden" name="id" value={book.id} />
                    <input type="hidden" name="decision" value="reject" />
                    <label className="block text-sm font-medium">
                      {t.rejectReason}
                      <input name="reason" required maxLength={300} placeholder={t.rejectReasonHint} className={inputClass + " mt-1"} />
                    </label>
                    <button type="submit" className="w-full rounded-lg bg-red-600 px-5 py-2.5 font-semibold text-white">
                      {t.rejectConfirm}
                    </button>
                  </form>
                </details>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
