import { Suspense } from "react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { hasLocale, type Locale } from "@/i18n/config";
import { getDictionary, type Dictionary } from "@/i18n/dictionaries";
import { getCurrentProfile } from "@/lib/auth";
import { daysLate, fill, formatDate } from "@/lib/format";
import { LATE_DAYS_COUNTED_AS_LOST } from "@/lib/pricing";
import { getRentalsForAdmin, type Rental } from "@/lib/rental-data";
import RentalRow from "@/components/RentalRow";
import PageShell, { buttonClass } from "@/components/PageShell";

export default async function AdminRentalsPage({ params }: PageProps<"/[lang]/admin/rentals">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  const dict = await getDictionary(lang);
  return (
    <PageShell title={dict.track.adminTitle} subtitle={dict.track.adminSubtitle}>
      <Suspense fallback={<p className="text-muted">{dict.auth.working}</p>}>
        <Content lang={lang} dict={dict} />
      </Suspense>
    </PageShell>
  );
}

async function Content({ lang, dict }: { lang: Locale; dict: Dictionary }) {
  const profile = await getCurrentProfile();
  if (!profile) redirect(`/${lang}/login?next=/${lang}/admin/rentals`);
  if (!profile.is_admin) notFound();
  const rentals = await getRentalsForAdmin();
  const t = dict.track;
  const toCheck = rentals.filter((r) => r.status === "returned" && !r.settled_at);
  const toPay = rentals.filter((r) => r.status === "returned" && r.settled_at);
  const late = rentals.filter((r) => r.status === "handed_over" && r.due_at && daysLate(r.due_at) > 0);
  const out = rentals.filter((r) => r.status === "handed_over" && !late.includes(r));

  const group = (title: string, list: Rental[], action: string, note?: (r: Rental) => string) => (
    <section>
      <h2 className="text-lg font-bold">{fill(title, { count: list.length })}</h2>
      {list.length === 0 ? (
        <p className="mt-2 text-sm text-muted">{t.adminNone}</p>
      ) : (
        <ul className="mt-3 space-y-3">
          {list.map((r) => (
            <RentalRow key={r.id} rental={r} lang={lang} dict={dict}
              detail={note ? <p className="mt-1 text-sm font-medium">{note(r)}</p> : null}>
              <Link href={`/${lang}/rentals/${r.id}`} className={buttonClass + " mt-3 w-full"}>{action}</Link>
            </RentalRow>
          ))}
        </ul>
      )}
    </section>
  );

  return (
    <div className="space-y-8">
      {group(t.adminToCheck, toCheck, t.adminCheck)}
      {group(t.adminToPay, toPay, t.adminPay, (r) => fill(t.adminAmounts, { refund: r.refund_amount ?? 0, payout: r.payout_amount ?? 0 }))}
      {group(t.adminLate, late, t.adminOpen, (r) => {
        const days = daysLate(r.due_at!);
        return fill(days > LATE_DAYS_COUNTED_AS_LOST ? t.adminLateLost : t.adminLateDays, { days });
      })}
      {group(t.adminOut, out, t.adminOpen, (r) => fill(t.dueOn, { date: formatDate(r.due_at!, lang) }))}
    </div>
  );
}
