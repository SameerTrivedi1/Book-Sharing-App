import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { hasLocale } from "@/i18n/config";
import { getDictionary } from "@/i18n/dictionaries";
import { isArea } from "@/lib/areas";
import { getCurrentProfile } from "@/lib/auth";
import { getMyOpenRental } from "@/lib/rental-data";
import RentForm from "@/components/forms/RentForm";
import FormMessage from "@/components/forms/FormMessage";
import { buttonClass, quietButtonClass } from "@/components/PageShell";
import { getBook, photoUrl } from "@/lib/book-data";
import { fill } from "@/lib/format";
import { RENTAL_PERIODS, depositFor, rentalFee } from "@/lib/pricing";
import { StatusBadge } from "@/components/BookSummary";

export default function BookPage({ params, searchParams }: PageProps<"/[lang]/books/[id]">) {
  // The book's id is only known when someone visits, so the whole page streams in.
  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-6">
      <Suspense fallback={<div aria-hidden className="mt-8 h-96 animate-pulse rounded-xl bg-line/50" />}>
        <BookContent params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function BookContent({ params, searchParams }: {
  params: PageProps<"/[lang]/books/[id]">["params"];
  searchParams: PageProps<"/[lang]/books/[id]">["searchParams"];
}) {
  const { lang, id } = await params;
  if (!hasLocale(lang)) notFound();
  const [dict, book, user, query] = await Promise.all([getDictionary(lang), getBook(id), getCurrentProfile(), searchParams]);
  if (!book) notFound();
  const openRental = user ? await getMyOpenRental(book.id, user.id) : null;
  const errorKey = typeof query.error === "string" ? query.error : null;
  const error = errorKey ? ((dict.rent.errors as Record<string, string>)[errorKey] ?? dict.rent.errors.generic) : null;
  const t = dict.book;
  const r = dict.rent;
  const isOwner = user?.id === book.owner_id;
  const profileComplete = !!(user?.area && user?.phone);
  const canRent = !!user && !isOwner && book.status === "approved" && book.is_available && !openRental && profileComplete;
  const note = (text: string) => <p className="rounded-lg bg-brand-soft px-4 py-3 text-sm">{text}</p>;
  const blocker = isOwner ? note(t.ownBook)
    : openRental ? (
      <div className="space-y-2">
        {note(openRental.status === "requested" ? r.alreadyRequested : r.alreadyAccepted)}
        <Link href={`/${lang}/rentals`} className={quietButtonClass + " w-full"}>{r.seeMyRentals}</Link>
      </div>
    )
    : !book.is_available ? note(r.rentedOut)
    : !user ? <Link href={`/${lang}/login?next=/${lang}/books/${book.id}`} className={buttonClass + " w-full"}>{r.loginToRent}</Link>
    : !profileComplete ? (
      <div className="space-y-2">
        {note(r.profileFirst)}
        <Link href={`/${lang}/profile`} className={buttonClass + " w-full"}>{dict.books.goToProfile}</Link>
      </div>
    )
    : null;

  return (
    <>
    <Link href={`/${lang}/books`} className="text-sm font-medium text-brand-text hover:underline">← {dict.book.back}</Link>
    <article className="mt-4 grid gap-8 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
      <div>
        {/* Swipe through the photos on a phone. */}
        <ul className="flex snap-x snap-mandatory gap-2 overflow-x-auto rounded-xl">
          {book.photos.map((path, i) => (
            <li key={path} className="w-full shrink-0 snap-center">
              {/* eslint-disable-next-line @next/next/no-img-element -- photos come straight from storage */}
              <img src={photoUrl(path)} loading={i === 0 ? "eager" : "lazy"}
                alt={fill(t.photo, { n: i + 1, total: book.photos.length })}
                className="aspect-[3/4] w-full rounded-xl border border-line bg-line object-cover" />
            </li>
          ))}
        </ul>
        {book.photos.length > 1 ? (
          <p className="mt-2 text-center text-xs text-muted">{fill(t.photo, { n: 1, total: book.photos.length })} →</p>
        ) : null}
      </div>

      <div>
        {book.status !== "approved" ? (
          <div className="mb-4 flex flex-wrap items-center gap-2 text-sm text-muted">
            <StatusBadge status={book.status} dict={dict} /> {t.notLive}
          </div>
        ) : null}
        <h1 className="text-2xl font-bold leading-tight sm:text-3xl">{book.title}</h1>
        <p className="mt-1 text-lg text-muted">{fill(t.by, { author: book.author })}</p>

        <dl className="mt-5 grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
          <div><dt className="text-muted">{t.category}</dt><dd className="font-medium">{dict.categories[book.category]}</dd></div>
          <div><dt className="text-muted">{t.condition}</dt><dd className="font-medium">{dict.books.conditions[book.condition]}</dd></div>
          <div><dt className="text-muted">{t.area}</dt><dd className="font-medium">{book.area && isArea(book.area) ? dict.areas[book.area] : "—"}</dd></div>
          <div><dt className="text-muted">{t.mrp}</dt><dd className="font-medium">₹{book.mrp}</dd></div>
        </dl>

        <section className="mt-6 rounded-xl border border-line bg-surface p-4">
          <h2 className="font-semibold">{t.rentTitle}</h2>
          {error ? <div className="mt-3"><FormMessage kind="error">{error}</FormMessage></div> : null}
          {canRent ? (
            <RentForm lang={lang} dict={dict} bookId={book.id} mrp={book.mrp}
              deposit={depositFor(book.mrp, user.clean_returns)} halfDeposit={depositFor(book.mrp, user.clean_returns) < book.mrp} />
          ) : (
            <>
              <ul className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4" data-testid="rent-prices">
                {RENTAL_PERIODS.map((days) => (
                  <li key={days} className="rounded-lg border border-line px-3 py-2 text-center">
                    <span className="block text-sm text-muted">{fill(t.period, { days })}</span>
                    <span className="block text-lg font-bold">₹{rentalFee(book.mrp, days)}</span>
                  </li>
                ))}
              </ul>
              <p className="mt-3 text-sm font-medium">{fill(t.deposit, { amount: user ? depositFor(book.mrp, user.clean_returns) : book.mrp })}</p>
              <p className="mt-1 text-xs text-muted">{t.depositNote}</p>
              <div className="mt-4">{blocker}</div>
            </>
          )}
        </section>
      </div>
    </article>
    </>
  );
}
