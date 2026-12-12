import { notFound } from "next/navigation";
import { hasLocale } from "@/i18n/config";
import { getDictionary } from "@/i18n/dictionaries";
import { RENTAL_PERIODS, RENTAL_RATES, rentalFee } from "@/lib/pricing";
import { fill } from "@/lib/format";

const CATEGORY_KEYS = [
  ["fiction", "📖"],
  ["selfHelp", "🌱"],
  ["motivational", "🔥"],
  ["psychology", "🧠"],
  ["history", "🏛️"],
  ["biography", "👤"],
  ["business", "💼"],
  ["spiritual", "🪔"],
  ["examPrep", "📝"],
  ["science", "🔬"],
  ["children", "🧸"],
  ["hindiLiterature", "✍️"],
] as const;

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
          <div className="mt-8 flex flex-wrap gap-3">
            <span
              aria-disabled="true"
              className="rounded-lg bg-brand px-5 py-3 font-semibold text-white opacity-90"
            >
              {dict.hero.browseCta}
            </span>
            <span
              aria-disabled="true"
              className="rounded-lg border border-brand-text px-5 py-3 font-semibold text-brand-text"
            >
              {dict.hero.listCta}
            </span>
          </div>
          <p className="mt-3 text-sm text-muted">{dict.hero.comingSoon}</p>
        </div>
      </section>

      <section className="mx-auto max-w-5xl px-4 py-12">
        <h2 className="text-2xl font-bold">{dict.categories.title}</h2>
        <ul className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
          {CATEGORY_KEYS.map(([key, icon]) => (
            <li
              key={key}
              className="flex items-center gap-3 rounded-xl border border-line bg-surface px-4 py-4"
            >
              <span aria-hidden className="text-2xl">{icon}</span>
              <span className="font-medium">{dict.categories[key]}</span>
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
        </div>
      </section>
    </>
  );
}
