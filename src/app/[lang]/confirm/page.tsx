import { Suspense } from "react";
import { notFound } from "next/navigation";
import { hasLocale, type Locale } from "@/i18n/config";
import { getDictionary, type Dictionary } from "@/i18n/dictionaries";
import AuthCard from "@/components/AuthCard";
import { ConfirmEmailForm } from "@/components/forms/AuthForms";

// The links in our emails (confirm account, reset password) open this page.
// The person taps a button to finish. The button matters: some email services
// open links in advance to scan them, which would otherwise use up the link.
export default async function ConfirmPage({ params, searchParams }: PageProps<"/[lang]/confirm">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  const dict = await getDictionary(lang);
  return (
    <Suspense>
      <Content lang={lang} dict={dict} searchParams={searchParams} />
    </Suspense>
  );
}

async function Content({
  lang,
  dict,
  searchParams,
}: {
  lang: Locale;
  dict: Dictionary;
  searchParams: PageProps<"/[lang]/confirm">["searchParams"];
}) {
  const query = await searchParams;
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
  const type = one(query.type) === "recovery" ? "recovery" : "email";
  const t = dict.confirm;
  const recovery = type === "recovery";
  return (
    <AuthCard
      title={recovery ? t.recoveryTitle : t.emailTitle}
      subtitle={recovery ? t.recoveryText : t.emailText}
    >
      <ConfirmEmailForm
        lang={lang}
        t={dict.auth}
        tokenHash={one(query.token_hash)}
        type={type}
        buttonLabel={recovery ? t.recoveryButton : t.emailButton}
      />
    </AuthCard>
  );
}
