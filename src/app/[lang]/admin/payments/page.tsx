import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { hasLocale, type Locale } from "@/i18n/config";
import { getDictionary, type Dictionary } from "@/i18n/dictionaries";
import { getCurrentProfile } from "@/lib/auth";
import { fill } from "@/lib/format";
import { getPaymentRecord, getPaymentsToCheck, paymentTotals } from "@/lib/payment-data";
import { rentalCode } from "@/lib/upi";
import { checkPayment } from "@/app/actions/payments";
import FormMessage from "@/components/forms/FormMessage";
import { inputClass } from "@/components/forms/Field";
import PageShell from "@/components/PageShell";

export default async function AdminPaymentsPage({ params, searchParams }: PageProps<"/[lang]/admin/payments">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  const dict = await getDictionary(lang);
  return (
    <PageShell title={dict.pay.adminTitle} subtitle={dict.pay.adminSubtitle}>
      <Suspense fallback={<p className="text-muted">{dict.auth.working}</p>}>
        <Content lang={lang} dict={dict} searchParams={searchParams} />
      </Suspense>
    </PageShell>
  );
}

const summaryClass =
  "cursor-pointer list-none rounded-lg border border-red-600 px-5 py-2.5 text-center font-semibold text-red-700 " +
  "dark:text-red-300 [&::-webkit-details-marker]:hidden group-open:hidden";

async function Content({ lang, dict, searchParams }: {
  lang: Locale;
  dict: Dictionary;
  searchParams: PageProps<"/[lang]/admin/payments">["searchParams"];
}) {
  const profile = await getCurrentProfile();
  if (!profile) redirect(`/${lang}/login?next=/${lang}/admin/payments`);
  if (!profile.is_admin) notFound();
  const [toCheck, record, query] = await Promise.all([getPaymentsToCheck(), getPaymentRecord(), searchParams]);
  const t = dict.pay;
  const totals = paymentTotals(record);
  const errorKey = typeof query.error === "string" ? query.error : null;
  const message = errorKey
    ? { kind: "error" as const, text: (t.errors as Record<string, string>)[errorKey] ?? t.errors.generic }
    : query.confirmed ? { kind: "success" as const, text: t.confirmedNote }
    : query.rejected ? { kind: "success" as const, text: t.rejectedNote }
    : null;
  const when = (iso: string | null) =>
    iso ? new Date(iso).toLocaleString(lang === "hi" ? "hi-IN" : "en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" }) : "";

  return (
    <div className="space-y-4">
      {message ? <FormMessage kind={message.kind}>{message.text}</FormMessage> : null}
      {toCheck.length === 0 ? (
        <p className="rounded-xl border border-dashed border-line px-4 py-10 text-center text-muted">{t.adminEmpty}</p>
      ) : (
        <ul className="space-y-3">
          {toCheck.map((p) => (
            <li key={p.id} className="rounded-xl border border-line bg-surface p-4" data-testid="payment-to-check">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className="text-2xl font-bold">₹{p.amount}</p>
                <p className="font-mono text-sm">{fill(t.reference, { reference: p.reference })}</p>
              </div>
              <p className="mt-1 text-sm">
                {fill(t.fromRenter, { name: p.rental?.renter_name ?? "", title: p.rental?.book?.title ?? "" })}
                {" · "}{rentalCode(p.rental_id)}
              </p>
              <p className="text-sm text-muted">{fill(t.breakdown, { fee: p.fee_part, deposit: p.deposit_part })} · {when(p.created_at)}</p>
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <form action={checkPayment}>
                  <input type="hidden" name="lang" value={lang} />
                  <input type="hidden" name="id" value={p.id} />
                  <input type="hidden" name="decision" value="received" />
                  <button type="submit" className="w-full rounded-lg bg-leaf px-5 py-2.5 font-semibold text-white">{t.received}</button>
                </form>
                <details className="group sm:contents">
                  <summary className={summaryClass}>{t.notReceivedButton}</summary>
                  <form action={checkPayment} className="mt-3 space-y-2 sm:col-span-2 sm:mt-0">
                    <input type="hidden" name="lang" value={lang} />
                    <input type="hidden" name="id" value={p.id} />
                    <input type="hidden" name="decision" value="not_received" />
                    <label className="block text-sm font-medium">
                      {t.notReceivedReason}
                      <input name="note" maxLength={300} placeholder={t.notReceivedHint} className={inputClass + " mt-1"} />
                    </label>
                    <button type="submit" className="w-full rounded-lg bg-red-600 px-5 py-2.5 font-semibold text-white">{t.notReceivedConfirm}</button>
                  </form>
                </details>
              </div>
            </li>
          ))}
        </ul>
      )}

      <section className="pt-6">
        <h2 className="text-xl font-bold">{t.record}</h2>
        <p className="mt-1 text-sm" data-testid="payment-totals">
          {fill(t.totals, { received: totals.received, fees: totals.fees, owners: totals.ownersShare, platform: totals.platformShare, deposits: totals.deposits })}
          {" "}{fill(t.totalsSent, { refunds: totals.refunds, payouts: totals.payouts })}
        </p>
        {record.length === 0 ? (
          <p className="mt-3 text-muted">{t.recordEmpty}</p>
        ) : (
          <ul className="mt-3 divide-y divide-line rounded-xl border border-line bg-surface">
            {record.map((p) => (
              <li key={p.id} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-4 py-3 text-sm" data-testid="payment-record">
                <span className="min-w-0 flex-1">
                  <span className="block font-medium">
                    {p.kind === "deposit_refund" ? `${t.kindRefund} · ` : p.kind === "owner_payout" ? `${t.kindPayout} · ` : ""}
                    {p.rental?.book?.title} · {p.rental?.renter_name}
                  </span>
                  <span className="block text-muted">{when(p.checked_at)} · <span className="font-mono">{p.reference}</span></span>
                </span>
                <span className="text-right">
                  <span className="block font-semibold">{p.kind === "rental_payment" ? "" : "− "}₹{p.amount}</span>
                  <span className={"block text-xs font-semibold " + (p.status === "confirmed" ? "text-leaf" : "text-red-700 dark:text-red-300")}>
                    {p.status === "confirmed" ? t.statusConfirmed : t.statusRejected}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
