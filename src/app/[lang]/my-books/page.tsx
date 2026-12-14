import { Suspense } from "react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { hasLocale, type Locale } from "@/i18n/config";
import { getDictionary, type Dictionary } from "@/i18n/dictionaries";
import { getCurrentProfile } from "@/lib/auth";
import { countPendingBooks, getMyBooks } from "@/lib/book-data";
import { countOpenRequests, countReturnsToSettle, countToHandOver } from "@/lib/rental-data";
import { countPaymentsToCheck } from "@/lib/payment-data";
import { fill } from "@/lib/format";
import { deleteBook } from "@/app/actions/books";
import BookSummary from "@/components/BookSummary";
import FormMessage from "@/components/forms/FormMessage";
import PageShell, { buttonClass } from "@/components/PageShell";

export default async function MyBooksPage({ params, searchParams }: PageProps<"/[lang]/my-books">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  const dict = await getDictionary(lang);
  return (
    <PageShell title={dict.books.myTitle} subtitle={dict.books.mySubtitle}
      action={<Link href={`/${lang}/books/new`} className={buttonClass}>{dict.books.listOne}</Link>}>
      <Suspense fallback={<p className="text-muted">{dict.auth.working}</p>}>
        <MyBooksContent lang={lang} dict={dict} searchParams={searchParams} />
      </Suspense>
    </PageShell>
  );
}

async function MyBooksContent({ lang, dict, searchParams }: {
  lang: Locale;
  dict: Dictionary;
  searchParams: PageProps<"/[lang]/my-books">["searchParams"];
}) {
  const user = await getCurrentProfile();
  if (!user) redirect(`/${lang}/login?next=/${lang}/my-books`);
  const [books, query, waiting, requests, paymentsWaiting, toHandOver, returnsWaiting] = await Promise.all([
    getMyBooks(user.id),
    searchParams,
    user.is_admin ? countPendingBooks() : Promise.resolve(0),
    countOpenRequests(user.id),
    user.is_admin ? countPaymentsToCheck() : Promise.resolve(0),
    countToHandOver(user.id),
    user.is_admin ? countReturnsToSettle() : Promise.resolve(0),
  ]);
  const t = dict.books;
  const notice = query.added ? t.added : query.removed ? t.removed : null;

  return (
    <div className="space-y-4">
      {notice ? <FormMessage kind="success">{notice}</FormMessage> : null}
      {requests > 0 ? (
        <Link href={`/${lang}/requests`} data-testid="requests-waiting"
          className="block rounded-lg border border-leaf bg-leaf/10 px-4 py-3 text-sm font-medium hover:underline">
          {fill(dict.rent.waitingOwner, { count: requests })}
        </Link>
      ) : null}
      {toHandOver > 0 ? (
        <Link href={`/${lang}/requests`} data-testid="handover-waiting"
          className="block rounded-lg border border-leaf bg-leaf/10 px-4 py-3 text-sm font-medium hover:underline">
          {fill(dict.track.handoverWaiting, { count: toHandOver })}
        </Link>
      ) : null}
      {returnsWaiting > 0 ? (
        <Link href={`/${lang}/admin/rentals`} data-testid="returns-waiting"
          className="block rounded-lg border border-brand bg-brand-soft px-4 py-3 text-sm font-medium hover:underline">
          {fill(dict.track.returnsWaiting, { count: returnsWaiting })}
        </Link>
      ) : null}
      {paymentsWaiting > 0 ? (
        <Link href={`/${lang}/admin/payments`} data-testid="payments-waiting"
          className="block rounded-lg border border-brand bg-brand-soft px-4 py-3 text-sm font-medium hover:underline">
          {fill(dict.pay.adminWaiting, { count: paymentsWaiting })}
        </Link>
      ) : null}
      {waiting > 0 ? (
        <Link href={`/${lang}/admin/books`} data-testid="admin-waiting"
          className="block rounded-lg border border-brand bg-brand-soft px-4 py-3 text-sm font-medium hover:underline">
          {fill(t.adminWaiting, { count: waiting })}
        </Link>
      ) : null}
      {books.length === 0 ? (
        <p className="rounded-xl border border-dashed border-line px-4 py-10 text-center text-muted">{t.empty}</p>
      ) : (
        <ul className="space-y-3">
          {books.map((book) => (
            <li key={book.id} className="rounded-xl border border-line bg-surface p-4" data-testid="my-book">
              <Link href={`/${lang}/books/${book.id}`} className="block hover:opacity-90"><BookSummary book={book} dict={dict} /></Link>
              <details className="mt-3 text-sm">
                <summary className="cursor-pointer text-muted hover:text-ink">{t.remove}</summary>
                <form action={deleteBook} className="mt-2 flex flex-wrap items-center gap-3">
                  <input type="hidden" name="lang" value={lang} />
                  <input type="hidden" name="id" value={book.id} />
                  <span>{t.removeAsk}</span>
                  <button type="submit" className="rounded-lg bg-red-600 px-3 py-1.5 font-medium text-white">{t.removeYes}</button>
                </form>
              </details>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
