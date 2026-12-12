import type { Dictionary } from "@/i18n/dictionaries";
import type { BookStatus } from "@/lib/books";
import { photoUrl, type Book } from "@/lib/book-data";
import { fill } from "@/lib/format";

const STATUS_STYLE: Record<BookStatus, string> = {
  pending: "bg-amber-100 text-amber-900 dark:bg-amber-950/60 dark:text-amber-200",
  approved: "bg-emerald-100 text-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-200",
  rejected: "bg-red-100 text-red-900 dark:bg-red-950/60 dark:text-red-200",
};

export function StatusBadge({ status, dict }: { status: BookStatus; dict: Dictionary }) {
  return (
    <span className={"inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold " + STATUS_STYLE[status]}>
      {dict.books.status[status]}
    </span>
  );
}

/** Cover photo, title, author and key facts of a book. */
export default function BookSummary({ book, dict, showStatus = true }: { book: Book; dict: Dictionary; showStatus?: boolean }) {
  return (
    <div className="flex gap-4">
      {/* eslint-disable-next-line @next/next/no-img-element -- photos come straight from storage */}
      <img src={photoUrl(book.photos[0])} alt="" loading="lazy"
        className="h-28 w-20 shrink-0 rounded-md border border-line object-cover" />
      <div className="min-w-0 flex-1">
        <h2 className="font-semibold leading-snug">{book.title}</h2>
        <p className="text-sm text-muted">{book.author}</p>
        <p className="mt-1 text-sm">
          {dict.categories[book.category]} · {fill(dict.books.mrpShort, { mrp: book.mrp })} · {dict.books.conditions[book.condition]}
        </p>
        {showStatus ? (
          <div className="mt-2">
            <StatusBadge status={book.status} dict={dict} />
          </div>
        ) : null}
        {book.status === "rejected" && book.reject_reason ? (
          <p className="mt-1 text-sm text-muted">{fill(dict.books.reason, { reason: book.reject_reason })}</p>
        ) : null}
      </div>
    </div>
  );
}
