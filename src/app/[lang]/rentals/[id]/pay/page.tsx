import { Suspense } from "react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import QRCode from "qrcode";
import { hasLocale } from "@/i18n/config";
import { getDictionary } from "@/i18n/dictionaries";
import { getCurrentUser } from "@/lib/auth";
import { photoUrl } from "@/lib/book-data";
import { fill } from "@/lib/format";
import { getLatestPayments } from "@/lib/payment-data";
import { getRental } from "@/lib/rental-data";
import { rentalCode, upiConfig, upiPayLink } from "@/lib/upi";
import { submitPayment } from "@/app/actions/payments";
import CopyButton from "@/components/CopyButton";
import Field, { inputClass } from "@/components/forms/Field";
import FormMessage from "@/components/forms/FormMessage";
import SubmitButton from "@/components/forms/SubmitButton";
import { buttonClass } from "@/components/PageShell";

export default function PayPage({ params, searchParams }: PageProps<"/[lang]/rentals/[id]/pay">) {
  // The rental's id is only known when someone visits, so the whole page streams in.
  return (
    <div className="mx-auto w-full max-w-md px-4 py-8">
      <Suspense fallback={<div aria-hidden className="h-96 animate-pulse rounded-2xl bg-line/50" />}>
        <PayContent params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function PayContent({ params, searchParams }: {
  params: PageProps<"/[lang]/rentals/[id]/pay">["params"];
  searchParams: PageProps<"/[lang]/rentals/[id]/pay">["searchParams"];
}) {
  const { lang, id } = await params;
  if (!hasLocale(lang)) notFound();
  const [dict, user, rental, query] = await Promise.all([getDictionary(lang), getCurrentUser(), getRental(id), searchParams]);
  if (!user) redirect(`/${lang}/login?next=/${lang}/rentals/${id}/pay`);
  if (!rental || rental.renter_id !== user.id) notFound();

  const t = dict.pay;
  const amount = rental.fee + rental.deposit;
  const payment = (await getLatestPayments([rental.id])).get(rental.id);
  const upi = upiConfig();
  const code = rentalCode(rental.id);
  const errorKey = typeof query.error === "string" ? query.error : null;
  const error = errorKey ? ((t.errors as Record<string, string>)[errorKey] ?? t.errors.generic) : null;

  let body;
  if (rental.status === "paid" || payment?.status === "confirmed") {
    body = <FormMessage kind="success">{t.paidDone}</FormMessage>;
  } else if (payment?.status === "submitted") {
    body = <FormMessage kind="success">{fill(t.waitingCheck, { reference: payment.reference })}</FormMessage>;
  } else if (rental.status !== "accepted") {
    body = <FormMessage kind="error">{t.errors.not_payable}</FormMessage>;
  } else if (!upi) {
    body = <FormMessage kind="error">{t.notSetUp}</FormMessage>;
  } else {
    const link = upiPayLink(upi, amount, `Rental ${code}`);
    const qr = await QRCode.toString(link, { type: "svg", margin: 1, width: 200, color: { dark: "#1f2933", light: "#ffffff" } });
    body = (
      <div className="space-y-6">
        {payment?.status === "rejected" ? (
          <FormMessage kind="error">{fill(t.notReceived, { reference: payment.reference, note: payment.note ?? "" }).replace(/\s+/g, " ")}</FormMessage>
        ) : null}
        <section>
          <h2 className="font-semibold">{fill(t.step1, { amount })}</h2>
          <dl className="mt-3 space-y-2 rounded-xl border border-line p-4 text-sm">
            <div className="flex items-center justify-between gap-2">
              <dt className="text-muted">{t.upiId}</dt>
              <dd className="flex items-center gap-2 font-mono font-medium" data-testid="upi-id">
                {upi.id} <CopyButton value={upi.id} label={t.copy} done={t.copied} />
              </dd>
            </div>
            <div className="flex justify-between gap-2"><dt className="text-muted">{t.payee}</dt><dd className="font-medium">{upi.name}</dd></div>
          </dl>
          <p className="mt-2 text-sm">{fill(t.note, { code })}</p>
          <a href={link} className={buttonClass + " mt-4 w-full"} data-testid="upi-link">{t.openApp}</a>
          <p className="mt-1 text-center text-xs text-muted">{t.openAppHint}</p>
          <p className="mt-4 text-sm text-muted">{t.scan}</p>
          <div className="mx-auto mt-2 w-48 rounded-lg bg-white p-2" aria-hidden
            // The QR code is drawn by the qrcode library from our own payment link.
            dangerouslySetInnerHTML={{ __html: qr }} />
        </section>
        <section>
          <h2 className="font-semibold">{t.step2}</h2>
          <form action={submitPayment} className="mt-3 space-y-3">
            <input type="hidden" name="lang" value={lang} />
            <input type="hidden" name="rentalId" value={rental.id} />
            <Field id={`reference-${rental.id}`} label={t.referenceLabel} hint={t.referenceHint}>
              <input id={`reference-${rental.id}`} name="reference" inputMode="numeric" autoComplete="off" required maxLength={20}
                className={inputClass + " font-mono tracking-wider"} />
            </Field>
            <SubmitButton label={t.submit} working={dict.auth.working} />
            <p className="text-center text-xs text-muted">{t.afterSubmit}</p>
          </form>
        </section>
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-line bg-surface p-6 shadow-sm">
      <Link href={`/${lang}/rentals`} className="text-sm font-medium text-brand-text hover:underline">← {dict.rent.myTitle}</Link>
      <h1 className="mt-3 text-2xl font-bold">{t.title}</h1>
      {rental.book ? (
        <div className="mt-4 flex items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element -- photos come straight from storage */}
          <img src={photoUrl(rental.book.photos[0])} alt="" className="h-16 w-12 rounded border border-line object-cover" />
          <div>
            <p className="font-medium">{rental.book.title}</p>
            <p className="text-sm text-muted">{fill(dict.book.period, { days: rental.days })}</p>
          </div>
        </div>
      ) : null}
      <div className="mt-4 rounded-xl bg-brand-soft p-4">
        <p className="text-sm text-muted">{t.amount}</p>
        <p className="text-3xl font-bold" data-testid="pay-amount">₹{amount}</p>
        <p className="text-sm">{fill(t.breakdown, { fee: rental.fee, deposit: rental.deposit })}</p>
      </div>
      {error ? <div className="mt-4"><FormMessage kind="error">{error}</FormMessage></div> : null}
      <div className="mt-6">{body}</div>
    </div>
  );
}
