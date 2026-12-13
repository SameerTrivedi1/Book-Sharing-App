import Link from "next/link";
import { notFound } from "next/navigation";
import { hasLocale } from "@/i18n/config";
import { getDictionary } from "@/i18n/dictionaries";
import { RENTAL_PERIODS, RENTAL_RATES, rentalFee } from "@/lib/pricing";
import { fill } from "@/lib/format";
import { CATEGORIES } from "@/lib/categories";


const EXAMPLE_MRP = 400;

export default async function HomePage({ params }: PageProps<"/[lang]">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  const dict = await getDictionary(lang);

  const steps = [
    [dict.howItWorks.step1Title, dict.howItWorks.step1Text],
    [dict.howItWorks.step2Title, dict.howItWorks.step2Text],
    [dict.howItWorks.step3Title, dict.howItWorks.step3Text],
  ];

  return (
    <>
      <section className="bg-brand-soft">
        <div className="mx-auto max-w-5xl px-4 py-12 sm:py-16">
          <h1 className="max-w-2xl text-3xl font-bold leading-tight sm:text-5xl">
            {dict.hero.title}
          </h1>
          <p className="mt-4 max-w-2xl text-lg text-muted">{dict.hero.subtitle}</p>
          <form action={`/${lang}/books`} className="mt-8 flex max-w-xl gap-2" role="search">
            <input name="q" type="search" aria-label={dict.browse.searchLabel} placeholder={dict.browse.searchPlaceholder}
              className="min-w-0 flex-1 rounded-lg border border-line bg-surface px-4 py-3 text-base text-ink placeholder:text-muted focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/30" />
            <button type="submit" className="rounded-lg bg-brand px-5 py-3 font-semibold text-white">{dict.browse.search}</button>
          </form>
          <div className="mt-4 flex flex-wrap gap-3">
            <Link href={`/${lang}/books`} className="rounded-lg bg-brand px-5 py-3 font-semibold text-white">
              {dict.hero.browseCta}
            </Link>
            <Link href={`/${lang}/books/new`} className="rounded-lg border border-brand-text px-5 py-3 font-semibold text-brand-text">
              {dict.hero.listCta}
            </Link>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-5xl px-4 py-12">
        <h2 className="text-2xl font-bold">{dict.categories.title}</h2>
        <ul className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
          {CATEGORIES.map(([key, icon]) => (
            <li key={key}>
              <Link href={`/${lang}/books?category=${key}`}
                className="flex h-full items-center gap-3 rounded-xl border border-line bg-surface px-4 py-4 hover:border-brand">
                <span aria-hidden className="text-2xl">{icon}</span>
                <span className="font-medium">{dict.categories[key]}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section className="border-y border-line bg-surface">
        <div className="mx-auto max-w-5xl px-4 py-12">
          <h2 className="text-2xl font-bold">{dict.howItWorks.title}</h2>
          <ol className="mt-6 grid gap-6 sm:grid-cols-3">
            {steps.map(([title, text], i) => (
              <li key={title} className="flex gap-4">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-leaf font-bold text-white">
                  {i + 1}
                </span>
                <div>
                  <h3 className="font-semibold">{title}</h3>
                  <p className="mt-1 text-muted">{text}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="mx-auto max-w-5xl px-4 py-12">
        <h2 className="text-2xl font-bold">{dict.pricing.title}</h2>
        <p className="mt-2 text-muted">{dict.pricing.subtitle}</p>
        <ul className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-4">
          {RENTAL_PERIODS.map((days) => (
            <li key={days} data-testid={`price-${days}`} className="rounded-xl border border-line bg-surface p-4">
              <p className="text-sm text-muted">{fill(dict.pricing.days, { days })}</p>
              <p className="mt-1 text-2xl font-bold text-brand-text">
                {RENTAL_RATES[days].percent}%{" "}
                <span className="text-sm font-normal text-muted">{dict.pricing.ofMrp}</span>
              </p>
              <p className="mt-2 text-sm">
                {fill(dict.pricing.example, { fee: rentalFee(EXAMPLE_MRP, days), days })}
              </p>
            </li>
          ))}
        </ul>
        <p className="mt-4 text-sm text-muted">{dict.pricing.depositNote}</p>
      </section>

      <section className="mx-auto max-w-5xl px-4 pb-14">
        <div className="rounded-2xl bg-leaf px-6 py-8 text-white">
          <h2 className="text-2xl font-bold">{dict.owners.title}</h2>
          <p className="mt-2 max-w-2xl opacity-90">{dict.owners.text}</p>
          <Link href={`/${lang}/books/new`}
            className="mt-5 inline-flex rounded-lg bg-white px-5 py-2.5 font-semibold text-leaf">
            {dict.owners.cta}
          </Link>
        </div>
      </section>
    </>
  );
}
