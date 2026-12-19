import { Suspense, type ReactNode } from "react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { hasLocale, type Locale } from "@/i18n/config";
import { getDictionary, type Dictionary } from "@/i18n/dictionaries";
import { getCurrentProfile, type Profile } from "@/lib/auth";
import { photoUrl } from "@/lib/book-data";
import { daysLate, fill, formatDate } from "@/lib/format";
import { getRentalPayments, type Payment } from "@/lib/payment-data";
import { LATE_DAYS_COUNTED_AS_LOST, RETURN_GRADES, lateFee, settleRental } from "@/lib/pricing";
import { getConditionPhotos, getRental, getRentalPeople, type ConditionPhoto, type Rental } from "@/lib/rental-data";
import { rentalCode, upiPayLink } from "@/lib/upi";
import { recordSettlementPayment, settleRental as settleAction } from "@/app/actions/tracking";
import { raiseDispute, resolveDispute } from "@/app/actions/disputes";
import { getDisputes, type Dispute } from "@/lib/dispute-data";
import ConditionForm from "@/components/forms/ConditionForm";
import Field, { inputClass } from "@/components/forms/Field";
import FormMessage from "@/components/forms/FormMessage";
import SubmitButton from "@/components/forms/SubmitButton";
import { quietButtonClass } from "@/components/PageShell";

export default function RentalPage({ params, searchParams }: PageProps<"/[lang]/rentals/[id]">) {
  // The rental's id is only known when someone visits, so the whole page streams in.
  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-8">
      <Suspense fallback={<div aria-hidden className="h-96 animate-pulse rounded-2xl bg-line/50" />}>
        <Content params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

const card = "rounded-2xl border border-line bg-surface p-5";

async function Content({ params, searchParams }: {
  params: PageProps<"/[lang]/rentals/[id]">["params"];
  searchParams: PageProps<"/[lang]/rentals/[id]">["searchParams"];
}) {
  const { lang, id } = await params;
  if (!hasLocale(lang)) notFound();
  const [dict, profile, rental, query] = await Promise.all([getDictionary(lang), getCurrentProfile(), getRental(id), searchParams]);
  if (!profile) redirect(`/${lang}/login?next=/${lang}/rentals/${id}`);
  if (!rental) notFound();
  const role = rental.owner_id === profile.id ? "owner" : rental.renter_id === profile.id ? "renter" : profile.is_admin ? "admin" : null;
  if (!role) notFound();

  const [photos, payments, disputes] = await Promise.all([
    getConditionPhotos(rental.id), getRentalPayments(rental.id), getDisputes(rental.id),
  ]);
  const t = dict.track;
  const errors = t.errors as Record<string, string>;
  const errorKey = typeof query.error === "string" ? query.error : null;
  const message = errorKey ? { kind: "error" as const, text: errors[errorKey] ?? errors.generic }
    : query.handedOver ? { kind: "success" as const, text: t.handedOverNote }
    : query.returned ? { kind: "success" as const, text: t.returnedNote }
    : query.settled ? { kind: "success" as const, text: t.settledNote }
    : query.recorded ? { kind: "success" as const, text: t.recordedNote }
    : query.reported ? { kind: "success" as const, text: dict.dispute.reportedNote }
    : query.resolved ? { kind: "success" as const, text: dict.dispute.resolvedNote }
    : null;
  const back = role === "owner" ? { href: `/${lang}/requests`, label: dict.rent.requestsTitle }
    : role === "renter" ? { href: `/${lang}/rentals`, label: dict.rent.myTitle }
    : { href: `/${lang}/admin/rentals`, label: t.adminTitle };

  return (
    <div className="space-y-5">
      <Link href={back.href} className="text-sm font-medium text-brand-text hover:underline">← {back.label}</Link>
      <header className="flex items-center gap-4">
        {rental.book ? (
          // eslint-disable-next-line @next/next/no-img-element -- photos come straight from storage
          <img src={photoUrl(rental.book.photos[0])} alt="" className="h-24 w-18 shrink-0 rounded-md border border-line object-cover" />
        ) : null}
        <div className="min-w-0">
          <h1 className="text-2xl font-bold leading-tight">{rental.book?.title}</h1>
          <p className="text-sm text-muted">{rental.book?.author}</p>
          <p className="mt-1 text-sm">{fill(dict.rent.summary, { days: rental.days, fee: rental.fee, deposit: rental.deposit })}</p>
          <p className="text-xs text-muted">{fill(t.code, { code: rentalCode(rental.id) })}</p>
        </div>
      </header>
      {message ? <FormMessage kind={message.kind}>{message.text}</FormMessage> : null}

      <Steps rental={rental} payments={payments} lang={lang} dict={dict} />
      <DueInfo rental={rental} lang={lang} dict={dict} />
      <NextStep rental={rental} role={role} profile={profile} payments={payments} lang={lang} dict={dict} />
      <Settlement rental={rental} role={profile.is_admin ? "admin" : role} payments={payments} dict={dict} />
      <Photos photos={photos} dict={dict} />
      <Problems rental={rental} role={role} profile={profile} disputes={disputes} payments={payments} lang={lang} dict={dict} />
    </div>
  );
}

/** The rental's journey, with a tick and a date for each step done. */
function Steps({ rental, payments, lang, dict }: { rental: Rental; payments: Payment[]; lang: Locale; dict: Dictionary }) {
  const t = dict.track;
  const paidAt = payments.find((p) => p.kind === "rental_payment" && p.status === "confirmed")?.checked_at ?? null;
  const steps: [string, string | null][] = [
    [t.steps.requested, rental.created_at],
    [t.steps.accepted, rental.status === "declined" || rental.status === "cancelled" ? null : rental.decided_at],
    [t.steps.paid, paidAt],
    [t.steps.handed_over, rental.handed_over_at],
    [t.steps.returned, rental.returned_at],
    [t.steps.closed, rental.closed_at],
  ];
  return (
    <section className={card}>
      <h2 className="sr-only">{t.stepsTitle}</h2>
      <ol className="space-y-2" data-testid="steps">
        {steps.map(([label, at]) => (
          <li key={label} className="flex items-center gap-3">
            <span aria-hidden className={"grid h-6 w-6 shrink-0 place-items-center rounded-full text-xs font-bold " +
              (at ? "bg-leaf text-white" : "border border-line text-muted")}>{at ? "✓" : ""}</span>
            <span className={at ? "font-medium" : "text-muted"}>{label}</span>
            {at ? <span className="ml-auto text-sm text-muted">{formatDate(at, lang)}</span> : null}
          </li>
        ))}
      </ol>
      {rental.status === "declined" || rental.status === "cancelled" ? (
        <p className="mt-3 text-sm font-medium">{dict.rent.status[rental.status]}</p>
      ) : null}
    </section>
  );
}

/** While the reader has the book: when it's due, and any late fee so far. */
function DueInfo({ rental, lang, dict }: { rental: Rental; lang: Locale; dict: Dictionary }) {
  if (rental.status !== "handed_over" || !rental.due_at || !rental.book) return null;
  const t = dict.track;
  const late = daysLate(rental.due_at);
  return (
    <section className={(late ? "bg-red-50 dark:bg-red-950/40 " : "bg-brand-soft ") + "rounded-2xl p-5"} data-testid="due">
      <p className="font-semibold">{fill(t.dueOn, { date: formatDate(rental.due_at, lang) })}</p>
      {late ? (
        <p className="mt-1 text-sm">{fill(t.lateSoFar, { days: late, fee: Math.min(lateFee(rental.book.mrp, late), rental.deposit) })}</p>
      ) : (
        <p className="mt-1 text-sm text-muted">{t.lateRule}</p>
      )}
    </section>
  );
}

/** What happens next, and the form for whoever has to do it. */
async function NextStep({ rental, role, profile, payments, lang, dict }: {
  rental: Rental;
  role: "owner" | "renter" | "admin";
  profile: Profile;
  payments: Payment[];
  lang: Locale;
  dict: Dictionary;
}) {
  const t = dict.track;
  const box = (title: string, children?: ReactNode) => (
    <section className={card} data-testid="next-step">
      <h2 className="font-semibold">{title}</h2>
      {children}
    </section>
  );

  switch (rental.status) {
    case "paid":
      return role === "owner"
        ? box(t.handoverTitle, <><p className="mt-1 mb-4 text-sm text-muted">{t.handoverHelp}</p>
            <ConditionForm lang={lang} dict={dict} rentalId={rental.id} stage="handover" /></>)
        : box(t.waitingHandover);
    case "handed_over": {
      const late = rental.due_at ? daysLate(rental.due_at) : 0;
      if (role === "owner") {
        return box(t.returnTitle, <><p className="mt-1 mb-4 text-sm text-muted">{t.returnHelp}</p>
          <ConditionForm lang={lang} dict={dict} rentalId={rental.id} stage="return" /></>);
      }
      if (profile.is_admin && late > LATE_DAYS_COUNTED_AS_LOST) {
        return box(fill(t.lostTitle, { days: late }), (
          <form action={settleAction} className="mt-3">
            <input type="hidden" name="lang" value={lang} />
            <input type="hidden" name="id" value={rental.id} />
            <input type="hidden" name="grade" value="lost" />
            <p className="mb-3 text-sm text-muted">{t.lostHelp}</p>
            <button type="submit" className="w-full rounded-lg bg-red-600 px-5 py-2.5 font-semibold text-white">{t.settleLost}</button>
          </form>
        ));
      }
      return box(role === "renter" ? t.enjoy : t.withReader);
    }
    case "returned":
      if (!rental.settled_at) {
        return profile.is_admin ? <SettleForm rental={rental} lang={lang} dict={dict} /> : box(t.checkingReturn);
      }
      return profile.is_admin ? <PayoutForms rental={rental} payments={payments} lang={lang} dict={dict} /> : box(t.sendingMoney);
    case "closed":
      return box(t.closedTitle, <p className="mt-1 text-sm text-muted">{t.closedHelp}</p>);
    default:
      return null;
  }
}

/** Admin: decide how the book came back. Each choice shows what it means in rupees. */
function SettleForm({ rental, lang, dict }: { rental: Rental; lang: Locale; dict: Dictionary }) {
  const t = dict.track;
  const mrp = rental.book?.mrp ?? 0;
  const suggested = rental.return_damaged ? "minor" : "normal";
  return (
    <section className={card} data-testid="settle">
      <h2 className="font-semibold">{t.settleTitle}</h2>
      <p className="mt-1 text-sm">
        {rental.return_damaged ? t.ownerSaysDamaged : t.ownerSaysFine}
        {rental.return_note ? ` “${rental.return_note}”` : ""}
      </p>
      <p className="text-sm text-muted">
        {rental.late_days ? fill(t.wasLate, { days: rental.late_days }) : t.onTime}
      </p>
      <form action={settleAction} className="mt-4 space-y-3">
        <input type="hidden" name="lang" value={lang} />
        <input type="hidden" name="id" value={rental.id} />
        <fieldset className="grid gap-2">
          <legend className="mb-1 text-sm font-medium">{t.gradeLabel}</legend>
          {RETURN_GRADES.map((grade) => {
            const s = settleRental({ mrp, deposit: rental.deposit, ownerShare: rental.owner_share, lateDays: rental.late_days ?? 0, grade });
            return (
              <label key={grade}
                className="flex cursor-pointer gap-2 rounded-lg border border-line bg-paper px-3 py-2.5 has-[:checked]:border-brand has-[:checked]:ring-2 has-[:checked]:ring-brand/30">
                <input type="radio" name="grade" value={grade} defaultChecked={grade === suggested} className="mt-1 accent-brand" />
                <span>
                  <span className="block font-medium">{t.grades[grade]}</span>
                  <span className="block text-xs text-muted">{t.gradeHints[grade]}</span>
                  <span className="block text-sm">{fill(t.gradeMoney, { refund: s.refund, payout: s.payout })}</span>
                </span>
              </label>
            );
          })}
        </fieldset>
        <SubmitButton label={t.settleSubmit} working={dict.auth.working} />
      </form>
    </section>
  );
}

/** Admin: send the refund and payout by UPI, then record each reference. */
async function PayoutForms({ rental, payments, lang, dict }: { rental: Rental; payments: Payment[]; lang: Locale; dict: Dictionary }) {
  const t = dict.track;
  const people = await getRentalPeople(rental);
  const items = [
    { kind: "deposit_refund", amount: rental.refund_amount ?? 0, person: people.renter, title: t.refundTo },
    { kind: "owner_payout", amount: rental.payout_amount ?? 0, person: people.owner, title: t.payoutTo },
  ].filter((i) => i.amount > 0 && !payments.some((p) => p.kind === i.kind && p.status === "confirmed"));
  return (
    <section className={card + " space-y-6"} data-testid="payouts">
      {items.map((item) => (
        <div key={item.kind}>
          <h2 className="font-semibold">{fill(item.title, { amount: item.amount, name: item.person?.full_name ?? "" })}</h2>
          <p className="mt-1 text-sm">
            {item.person?.upi_id ? <>{t.theirUpi} <span className="font-mono font-medium">{item.person.upi_id}</span></> : t.noUpi}
            {item.person?.phone ? <> · 📞 {item.person.phone}</> : null}
          </p>
          {item.person?.upi_id ? (
            <a href={upiPayLink({ id: item.person.upi_id, name: item.person.full_name }, item.amount, `BookShare ${rentalCode(rental.id)}`)}
              className={quietButtonClass + " mt-2 w-full"}>{t.openUpiApp}</a>
          ) : null}
          <form action={recordSettlementPayment} className="mt-3 space-y-2">
            <input type="hidden" name="lang" value={lang} />
            <input type="hidden" name="id" value={rental.id} />
            <input type="hidden" name="kind" value={item.kind} />
            <Field id={`ref-${item.kind}-${rental.id}`} label={t.referenceLabel}>
              <input id={`ref-${item.kind}-${rental.id}`} name="reference" inputMode="numeric" autoComplete="off" required maxLength={20}
                className={inputClass + " font-mono tracking-wider"} />
            </Field>
            <SubmitButton label={t.recordSubmit} working={dict.auth.working} />
          </form>
        </div>
      ))}
    </section>
  );
}

/** After settling: the deposit, what was taken from it and why, and the payout. */
function Settlement({ rental, role, payments, dict }: { rental: Rental; role: string; payments: Payment[]; dict: Dictionary }) {
  if (!rental.settled_at || !rental.grade) return null;
  const t = dict.track;
  const sent = (kind: string) => payments.find((p) => p.kind === kind && p.status === "confirmed");
  const refund = sent("deposit_refund");
  const payout = sent("owner_payout");
  const row = (label: string, value: string, strong = false) => (
    <div className={"flex justify-between gap-3 " + (strong ? "font-semibold" : "")}><dt>{label}</dt><dd>{value}</dd></div>
  );
  return (
    <section className={card} data-testid="settlement">
      <h2 className="font-semibold">{fill(t.settlementTitle, { grade: t.grades[rental.grade] })}</h2>
      <dl className="mt-3 space-y-1 text-sm">
        {role !== "owner" ? (
          <>
            {row(t.deposit, `₹${rental.deposit}`)}
            {rental.damage_charge ? row(t.damageLine, `− ₹${rental.damage_charge}`) : null}
            {rental.late_fee ? row(fill(t.lateLine, { days: rental.late_days ?? 0 }), `− ₹${rental.late_fee}`) : null}
            {row(t.refundLine, `₹${rental.refund_amount}`, true)}
            {refund ? <p className="text-xs text-leaf">{fill(t.sentRef, { reference: refund.reference })}</p> : null}
          </>
        ) : null}
        {role !== "renter" ? (
          <div className={role === "admin" ? "border-t border-line pt-2" : ""}>
            {row(t.payoutLine, `₹${rental.payout_amount}`, true)}
            {payout ? <p className="text-xs text-leaf">{fill(t.sentRef, { reference: payout.reference })}</p> : null}
          </div>
        ) : null}
      </dl>
    </section>
  );
}

/** Condition photos taken at hand-over and at return, side by side. */
function Photos({ photos, dict }: { photos: ConditionPhoto[]; dict: Dictionary }) {
  if (photos.length === 0) return null;
  const t = dict.track;
  return (
    <section className={card}>
      <h2 className="font-semibold">{t.photosTitle}</h2>
      {(["handover", "return"] as const).map((stage) => {
        const list = photos.filter((p) => p.stage === stage);
        if (list.length === 0) return null;
        return (
          <div key={stage} className="mt-3">
            <h3 className="text-sm text-muted">{stage === "handover" ? t.atHandover : t.atReturn}</h3>
            <ul className="mt-2 grid grid-cols-4 gap-2" data-testid={`photos-${stage}`}>
              {list.map((p) => (
                <li key={p.id}>
                  {p.url ? (
                    <a href={p.url} target="_blank" rel="noreferrer">
                      {/* eslint-disable-next-line @next/next/no-img-element -- short-lived private links */}
                      <img src={p.url} alt="" className="aspect-[3/4] w-full rounded-lg border border-line object-cover" />
                    </a>
                  ) : null}
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </section>
  );
}

/** Problem reports: the reader or owner can report one; an admin answers it. */
function Problems({ rental, role, profile, disputes, payments, lang, dict }: {
  rental: Rental;
  role: "owner" | "renter" | "admin";
  profile: Profile;
  disputes: Dispute[];
  payments: Payment[];
  lang: Locale;
  dict: Dictionary;
}) {
  const t = dict.dispute;
  const canReport = role !== "admin" && ["paid", "handed_over", "returned", "closed"].includes(rental.status)
    && !disputes.some((d) => d.status === "open" && d.raised_by === profile.id);
  const canRegrade = rental.status === "returned" && !!rental.settled_at
    && !payments.some((p) => p.kind !== "rental_payment" && p.status === "confirmed");
  if (disputes.length === 0 && !canReport) return null;
  const who = (d: Dispute) => (d.raised_by === rental.renter_id ? t.byReader : t.byOwner);
  return (
    <section className={card} id="problem" data-testid="problems">
      <h2 className="font-semibold">{t.title}</h2>
      {disputes.length ? (
        <ul className="mt-3 space-y-3">
          {disputes.map((d) => (
            <li key={d.id} className="rounded-lg border border-line p-3 text-sm" data-testid="dispute">
              <p className="text-xs text-muted">{who(d)} · {formatDate(d.created_at, lang)}</p>
              <p className="mt-1">{d.reason}</p>
              {d.status === "resolved" ? (
                <p className="mt-2 rounded bg-leaf/10 px-2 py-1.5"><span className="font-medium">{t.answer}</span> {d.decision}
                  {d.new_grade ? ` (${fill(t.regraded, { grade: dict.track.grades[d.new_grade as keyof typeof dict.track.grades] })})` : ""}</p>
              ) : profile.is_admin ? (
                <form action={resolveDispute} className="mt-3 space-y-2">
                  <input type="hidden" name="lang" value={lang} />
                  <input type="hidden" name="id" value={d.id} />
                  <input type="hidden" name="rentalId" value={rental.id} />
                  <label className="block font-medium">
                    {t.decisionLabel}
                    <textarea name="decision" required maxLength={500} rows={2} placeholder={t.decisionHint} className={inputClass + " mt-1"} />
                  </label>
                  {canRegrade ? (
                    <label className="block font-medium">
                      {t.regradeLabel}
                      <select name="grade" defaultValue="" className={inputClass + " mt-1"}>
                        <option value="">{fill(t.keepGrade, { grade: rental.grade ? dict.track.grades[rental.grade] : "" })}</option>
                        {RETURN_GRADES.filter((g) => g !== rental.grade).map((g) => (
                          <option key={g} value={g}>{dict.track.grades[g]}</option>
                        ))}
                      </select>
                    </label>
                  ) : null}
                  <SubmitButton label={t.resolveSubmit} working={dict.auth.working} />
                </form>
              ) : (
                <p className="mt-2 text-muted">{t.waiting}</p>
              )}
            </li>
          ))}
        </ul>
      ) : null}
      {canReport ? (
        <details className="mt-3 text-sm">
          <summary className="cursor-pointer font-medium text-brand-text">{t.report}</summary>
          <form action={raiseDispute} className="mt-3 space-y-2">
            <input type="hidden" name="lang" value={lang} />
            <input type="hidden" name="id" value={rental.id} />
            <label className="block font-medium">
              {t.reasonLabel}
              <textarea name="reason" required minLength={10} maxLength={500} rows={3} placeholder={t.reasonHint} className={inputClass + " mt-1"} />
            </label>
            <SubmitButton label={t.reportSubmit} working={dict.auth.working} />
          </form>
        </details>
      ) : null}
    </section>
  );
}
