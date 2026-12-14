import { Suspense } from "react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { hasLocale, type Locale } from "@/i18n/config";
import { getDictionary, type Dictionary } from "@/i18n/dictionaries";
import { getCurrentUser } from "@/lib/auth";
import { getMyRentals } from "@/lib/rental-data";
import { getLatestPayments } from "@/lib/payment-data";
import { fill } from "@/lib/format";
import { cancelRental } from "@/app/actions/rentals";
import RentalRow from "@/components/RentalRow";
import FormMessage from "@/components/forms/FormMessage";
import PageShell, { buttonClass, quietButtonClass } from "@/components/PageShell";

export default async function MyRentalsPage({ params, searchParams }: PageProps<"/[lang]/rentals">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  const dict = await getDictionary(lang);
  return (
    <PageShell title={dict.rent.myTitle} subtitle={dict.rent.mySubtitle}
      action={<Link href={`/${lang}/books`} className={buttonClass}>{dict.rent.browse}</Link>}>
      <Suspense fallback={<p className="text-muted">{dict.auth.working}</p>}>
        <Content lang={lang} dict={dict} searchParams={searchParams} />
      </Suspense>
    </PageShell>
  );
}

async function Content({ lang, dict, searchParams }: {
  lang: Locale;
  dict: Dictionary;
  searchParams: PageProps<"/[lang]/rentals">["searchParams"];
}) {
  const user = await getCurrentUser();
  if (!user) redirect(`/${lang}/login?next=/${lang}/rentals`);
  const [rentals, query] = await Promise.all([getMyRentals(user.id), searchParams]);
  const payments = await getLatestPayments(rentals.filter((r) => r.status === "accepted").map((r) => r.id));
  const t = dict.rent;
  const errorKey = typeof query.error === "string" ? query.error : null;
  const message = errorKey
    ? { kind: "error" as const, text: (t.errors as Record<string, string>)[errorKey] ?? t.errors.generic }
    : query.requested ? { kind: "success" as const, text: t.requested }
    : query.cancelled ? { kind: "success" as const, text: t.cancelled }
    : query.paid ? { kind: "success" as const, text: dict.pay.paidNotice }
    : null;

  return (
    <div className="space-y-4">
      {message ? <FormMessage kind={message.kind}>{message.text}</FormMessage> : null}
      {rentals.length === 0 ? (
        <p className="rounded-xl border border-dashed border-line px-4 py-10 text-center text-muted">{t.myEmpty}</p>
      ) : (
        <ul className="space-y-3">
          {rentals.map((rental) => (
            <RentalRow key={rental.id} rental={rental} lang={lang} dict={dict}>
              {rental.status === "accepted" ? (
                payments.get(rental.id)?.status === "submitted" ? (
                  <p className="mt-3 rounded-lg bg-brand-soft px-4 py-2.5 text-sm font-medium">{dict.pay.checking}</p>
                ) : (
                  <Link href={`/${lang}/rentals/${rental.id}/pay`} className={buttonClass + " mt-3 w-full"}>
                    {fill(dict.pay.payNow, { amount: rental.fee + rental.deposit })}
                  </Link>
                )
              ) : null}
              {["paid", "handed_over", "returned", "closed"].includes(rental.status) ? (
                <Link href={`/${lang}/rentals/${rental.id}`} className={quietButtonClass + " mt-3 w-full"}>{dict.track.open}</Link>
              ) : null}
              {rental.status === "requested" || rental.status === "accepted" ? (
                <details className="mt-3 text-sm">
                  <summary className="cursor-pointer text-muted hover:text-ink">{t.cancel}</summary>
                  <form action={cancelRental} className="mt-2 flex flex-wrap items-center gap-3">
                    <input type="hidden" name="lang" value={lang} />
                    <input type="hidden" name="id" value={rental.id} />
                    <span>{t.cancelAsk}</span>
                    <button type="submit" className="rounded-lg bg-red-600 px-3 py-1.5 font-medium text-white">{t.cancelYes}</button>
                  </form>
                </details>
              ) : null}
            </RentalRow>
          ))}
        </ul>
      )}
    </div>
  );
}
