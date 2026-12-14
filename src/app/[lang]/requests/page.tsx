import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { hasLocale, type Locale } from "@/i18n/config";
import { getDictionary, type Dictionary } from "@/i18n/dictionaries";
import { isArea } from "@/lib/areas";
import { getCurrentUser } from "@/lib/auth";
import { fill } from "@/lib/format";
import { getRequestsForOwner } from "@/lib/rental-data";
import { respondRental } from "@/app/actions/rentals";
import RentalRow from "@/components/RentalRow";
import FormMessage from "@/components/forms/FormMessage";
import { inputClass } from "@/components/forms/Field";
import Link from "next/link";
import PageShell, { buttonClass, quietButtonClass } from "@/components/PageShell";

export default async function RequestsPage({ params, searchParams }: PageProps<"/[lang]/requests">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  const dict = await getDictionary(lang);
  return (
    <PageShell title={dict.rent.requestsTitle} subtitle={dict.rent.requestsSubtitle}>
      <Suspense fallback={<p className="text-muted">{dict.auth.working}</p>}>
        <Content lang={lang} dict={dict} searchParams={searchParams} />
      </Suspense>
    </PageShell>
  );
}

async function Content({ lang, dict, searchParams }: {
  lang: Locale;
  dict: Dictionary;
  searchParams: PageProps<"/[lang]/requests">["searchParams"];
}) {
  const user = await getCurrentUser();
  if (!user) redirect(`/${lang}/login?next=/${lang}/requests`);
  const [rentals, query] = await Promise.all([getRequestsForOwner(user.id), searchParams]);
  const t = dict.rent;
  const errorKey = typeof query.error === "string" ? query.error : null;
  const message = errorKey
    ? { kind: "error" as const, text: (t.errors as Record<string, string>)[errorKey] ?? t.errors.generic }
    : query.accepted ? { kind: "success" as const, text: t.acceptedNote }
    : query.declined ? { kind: "success" as const, text: t.declinedNote }
    : null;

  return (
    <div className="space-y-4">
      {message ? <FormMessage kind={message.kind}>{message.text}</FormMessage> : null}
      {rentals.length === 0 ? (
        <p className="rounded-xl border border-dashed border-line px-4 py-10 text-center text-muted">{t.requestsEmpty}</p>
      ) : (
        <ul className="space-y-3">
          {rentals.map((rental) => (
            <RentalRow key={rental.id} rental={rental} lang={lang} dict={dict} detail={
              <>
                <p className="mt-1 text-sm text-muted">
                  👤 {rental.renter_area && isArea(rental.renter_area)
                    ? fill(t.from, { name: rental.renter_name, area: dict.areas[rental.renter_area] })
                    : fill(t.fromNoArea, { name: rental.renter_name })}
                </p>
                <p className="text-sm font-medium text-leaf">{fill(t.youEarn, { amount: rental.owner_share })}</p>
              </>
            }>
              {rental.status === "requested" ? (
                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  <form action={respondRental}>
                    <input type="hidden" name="lang" value={lang} />
                    <input type="hidden" name="id" value={rental.id} />
                    <input type="hidden" name="decision" value="accept" />
                    <button type="submit" className="w-full rounded-lg bg-leaf px-5 py-2.5 font-semibold text-white">{t.accept}</button>
                  </form>
                  {/* The reason box only opens after choosing Decline, so it's clear what it's for. */}
                  <details className="group sm:contents">
                    <summary className="cursor-pointer list-none rounded-lg border border-red-600 px-5 py-2.5 text-center font-semibold text-red-700 dark:text-red-300 [&::-webkit-details-marker]:hidden group-open:hidden">{t.decline}</summary>
                    <form action={respondRental} className="mt-3 space-y-2 sm:col-span-2 sm:mt-0">
                      <input type="hidden" name="lang" value={lang} />
                      <input type="hidden" name="id" value={rental.id} />
                      <input type="hidden" name="decision" value="decline" />
                      <label className="block text-sm font-medium">
                        {t.declineReason}
                        <input name="reason" maxLength={300} placeholder={t.declineHint} className={inputClass + " mt-1"} />
                      </label>
                      <button type="submit" className="w-full rounded-lg bg-red-600 px-5 py-2.5 font-semibold text-white">
                        {t.declineConfirm}
                      </button>
                    </form>
                  </details>
                </div>
              ) : null}
              {rental.status === "paid" || rental.status === "handed_over" ? (
                <Link href={`/${lang}/rentals/${rental.id}`} className={buttonClass + " mt-3 w-full"}>
                  {rental.status === "paid" ? dict.track.handoverButton : dict.track.returnButton}
                </Link>
              ) : rental.status === "returned" || rental.status === "closed" ? (
                <Link href={`/${lang}/rentals/${rental.id}`} className={quietButtonClass + " mt-3 w-full"}>{dict.track.open}</Link>
              ) : null}
            </RentalRow>
          ))}
        </ul>
      )}
    </div>
  );
}
