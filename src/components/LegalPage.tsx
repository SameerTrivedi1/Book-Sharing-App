import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";

type Section = { heading: string; body: string[] };

/** A terms or privacy page: a note that it's a draft, then numbered sections. */
export default function LegalPage({ doc, dict }: { lang: Locale; doc: { title: string; updated: string; intro: string; sections: Section[] }; dict: Dictionary }) {
  return (
    <article className="mx-auto w-full max-w-2xl px-4 py-10">
      <h1 className="text-2xl font-bold">{doc.title}</h1>
      <p className="mt-1 text-sm text-muted">{doc.updated}</p>
      <p className="mt-4 rounded-lg bg-amber-100 px-4 py-3 text-sm text-amber-950 dark:bg-amber-950/60 dark:text-amber-100">{dict.legal.draftNote}</p>
      <p className="mt-4">{doc.intro}</p>
      <ol className="mt-6 space-y-6">
        {doc.sections.map((section, i) => (
          <li key={section.heading}>
            <h2 className="font-semibold">{i + 1}. {section.heading}</h2>
            {section.body.map((para) => (
              <p key={para} className="mt-2 text-sm leading-relaxed">{para}</p>
            ))}
          </li>
        ))}
      </ol>
    </article>
  );
}
