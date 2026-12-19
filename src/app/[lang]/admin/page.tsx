import { Suspense } from "react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { hasLocale, type Locale } from "@/i18n/config";
import { getDictionary, type Dictionary } from "@/i18n/dictionaries";
import { getCurrentProfile } from "@/lib/auth";
import { countPendingBooks } from "@/lib/book-data";
import { getOpenDisputes } from "@/lib/dispute-data";
import { daysLate, fill, formatDate } from "@/lib/format";
import { countPaymentsToCheck, getPaymentRecord, paymentTotals } from "@/lib/payment-data";
import { getRentalsForAdmin } from "@/lib/rental-data";
import PageShell from "@/components/PageShell";

export default async function AdminDashboard({ params }: PageProps<"/[lang]/admin">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  const dict = await getDictionary(lang);
  return (
    <PageShell title={dict.dashboard.title} subtitle={dict.dashboard.subtitle}>
      <Suspense fallback={<p className="text-muted">{dict.auth.working}</p>}>
        <Content lang={lang} dict={dict} />
      </Suspense>
    </PageShell>
  );
}

async function Content({ lang, dict }: { lang: Locale; dict: Dictionary }) {
  const profile = await getCurrentProfile();
  if (!profile) redirect(`/${lang}/login?next=/${lang}/admin`);
  if (!profile.is_admin) notFound();
  const [books, payments, rentals, disputes, record] = await Promise.all([
    countPendingBooks(), countPaymentsToCheck(), getRentalsForAdmin(), getOpenDisputes(), getPaymentRecord(1000),
  ]);
  const t = dict.dashboard;
  const toCheck = rentals.filter((r) => r.status === "returned" && !r.settled_at).length;
  const toPay = rentals.filter((r) => r.status === "returned" && r.settled_at).length;
  const late = rentals.filter((r) => r.status === "handed_over" && r.due_at && daysLate(r.due_at) > 0).length;
  const out = rentals.filter((r) => r.status === "handed_over").length;
  const totals = paymentTotals(record);

  const tiles: { label: string; count: number; href: string; id: string }[] = [
    { id: "books", label: t.books, count: books, href: `/${lang}/admin/books` },
    { id: "payments", label: t.payments, count: payments, href: `/${lang}/admin/payments` },
    { id: "returns", label: t.returns, count: toCheck, href: `/${lang}/admin/rentals` },
    { id: "payouts", label: t.payouts, count: toPay, href: `/${lang}/admin/rentals` },
    { id: "late", label: t.late, count: late, href: `/${lang}/admin/rentals` },
    { id: "disputes", label: t.disputes, count: disputes.length, href: "#disputes" },
  ];

  return (
    <div className="space-y-8">
      <section>
        <h2 className="text-lg font-bold">{t.todo}</h2>
        <ul className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
          {tiles.map((tile) => (
            <li key={tile.id}>
              <Link href={tile.href} data-testid={`tile-${tile.id}`}
                className={"block rounded-xl border p-4 hover:shadow-sm " +
                  (tile.count ? "border-brand bg-brand-soft" : "border-line bg-surface")}>
                <span className="block text-3xl font-bold">{tile.count}</span>
                <span className="block text-sm">{tile.label}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section>
        <h2 className="text-lg font-bold">{t.money}</h2>
        <dl className="mt-3 grid gap-2 rounded-xl border border-line bg-surface p-4 text-sm sm:grid-cols-2" data-testid="money">
          {[
            [t.received, totals.received],
            [t.platform, totals.platformShare],
            [t.owners, totals.ownersShare],
            [t.deposits, totals.deposits],
            [t.refunds, totals.refunds],
            [t.payoutsSent, totals.payouts],
          ].map(([label, value]) => (
            <div key={label} className="flex justify-between gap-3"><dt className="text-muted">{label}</dt><dd className="font-semibold">₹{value}</dd></div>
          ))}
        </dl>
        <p className="mt-2 text-sm text-muted">{fill(t.withReaders, { count: out })}</p>
      </section>

      <section id="disputes">
        <h2 className="text-lg font-bold">{fill(t.openDisputes, { count: disputes.length })}</h2>
        {disputes.length === 0 ? (
          <p className="mt-2 text-sm text-muted">{t.noDisputes}</p>
        ) : (
          <ul className="mt-3 space-y-2">
            {disputes.map((d) => (
              <li key={d.id}>
                <Link href={`/${lang}/rentals/${d.rental_id}#problem`} data-testid="open-dispute"
                  className="block rounded-xl border border-line bg-surface p-4 text-sm hover:shadow-sm">
                  <span className="block font-medium">{d.rental?.book?.title}</span>
                  <span className="block text-xs text-muted">
                    {d.raised_by === d.rental?.renter_id ? dict.dispute.byReader : dict.dispute.byOwner} · {formatDate(d.created_at, lang)}
                  </span>
                  <span className="mt-1 block line-clamp-2">{d.reason}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <nav className="grid gap-2 sm:grid-cols-3">
        <Link href={`/${lang}/admin/books`} className="rounded-lg border border-line bg-surface px-4 py-2.5 text-center font-medium">{dict.nav.admin}</Link>
        <Link href={`/${lang}/admin/payments`} className="rounded-lg border border-line bg-surface px-4 py-2.5 text-center font-medium">{dict.nav.payments}</Link>
        <Link href={`/${lang}/admin/rentals`} className="rounded-lg border border-line bg-surface px-4 py-2.5 text-center font-medium">{dict.nav.returns}</Link>
      </nav>
    </div>
  );
}
