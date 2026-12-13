import Link from "next/link";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import { isArea } from "@/lib/areas";
import { photoUrl, type Book } from "@/lib/book-data";
import { fill } from "@/lib/format";
import { rentalFee } from "@/lib/pricing";

/** A book in the browse grid: cover, title, author, area and the lowest rental fee. */
export default function BookCard({ book, lang, dict }: { book: Book; lang: Locale; dict: Dictionary }) {
  return (
    <Link href={`/${lang}/books/${book.id}`} data-testid="book-card"
      className="group flex h-full flex-col overflow-hidden rounded-xl border border-line bg-surface hover:border-brand">
      <div className="relative">
        {/* eslint-disable-next-line @next/next/no-img-element -- photos come straight from storage */}
        <img src={photoUrl(book.photos[0])} alt="" loading="lazy" className="aspect-[3/4] w-full bg-line object-cover" />
        {!book.is_available ? (
          <span className="absolute top-2 left-2 rounded-full bg-ink/85 px-2.5 py-0.5 text-xs font-semibold text-paper">
            {dict.rent.rentedOutBadge}
          </span>
        ) : null}
      </div>
      <div className="flex flex-1 flex-col p-3">
        <h2 className="line-clamp-2 font-semibold leading-snug group-hover:underline">{book.title}</h2>
        <p className="line-clamp-1 text-sm text-muted">{book.author}</p>
        {book.area && isArea(book.area) ? <p className="mt-1 line-clamp-1 text-xs text-muted">📍 {dict.areas[book.area]}</p> : null}
        <p className="mt-auto pt-2 font-semibold text-brand-text">{fill(dict.browse.from, { fee: rentalFee(book.mrp, 7) })}</p>
      </div>
    </Link>
  );
}
