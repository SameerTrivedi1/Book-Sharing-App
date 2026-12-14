import Link from "next/link";
import type { ReactNode } from "react";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import { photoUrl } from "@/lib/book-data";
import { fill } from "@/lib/format";
import type { Rental, RentalStatus } from "@/lib/rental-data";

const STYLE: Partial<Record<RentalStatus, string>> = {
  requested: "bg-amber-100 text-amber-900 dark:bg-amber-950/60 dark:text-amber-200",
  accepted: "bg-emerald-100 text-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-200",
  declined: "bg-red-100 text-red-900 dark:bg-red-950/60 dark:text-red-200",
  paid: "bg-sky-100 text-sky-900 dark:bg-sky-950/60 dark:text-sky-200",
  handed_over: "bg-violet-100 text-violet-900 dark:bg-violet-950/60 dark:text-violet-200",
  returned: "bg-amber-100 text-amber-900 dark:bg-amber-950/60 dark:text-amber-200",
};

/** One rental: the book, the period and price, its status, and any buttons passed in. */
export default function RentalRow({ rental, lang, dict, detail, children }: {
  rental: Rental;
  lang: Locale;
  dict: Dictionary;
  detail?: ReactNode;
  children?: ReactNode;
}) {
  const t = dict.rent;
  const reason = rental.status === "declined" && rental.decline_reason
    ? rental.decline_reason === "taken" ? t.declinedTaken : fill(t.reason, { reason: rental.decline_reason })
    : null;
  return (
    <li className="rounded-xl border border-line bg-surface p-4" data-testid="rental">
      <div className="flex gap-4">
        {rental.book ? (
          <Link href={`/${lang}/books/${rental.book.id}`} className="shrink-0">
            {/* eslint-disable-next-line @next/next/no-img-element -- photos come straight from storage */}
            <img src={photoUrl(rental.book.photos[0])} alt="" loading="lazy"
              className="h-24 w-18 rounded-md border border-line object-cover" />
          </Link>
        ) : null}
        <div className="min-w-0 flex-1">
          <h2 className="font-semibold leading-snug">{rental.book?.title}</h2>
          <p className="text-sm text-muted">{rental.book?.author}</p>
          <p className="mt-1 text-sm">{fill(t.summary, { days: rental.days, fee: rental.fee, deposit: rental.deposit })}</p>
          {detail}
          <span className={"mt-2 inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold " +
            (STYLE[rental.status] ?? "bg-line text-ink")}>
            {t.status[rental.status]}
          </span>
          {reason ? <p className="mt-1 text-sm text-muted">{reason}</p> : null}
        </div>
      </div>
      {children}
    </li>
  );
}
