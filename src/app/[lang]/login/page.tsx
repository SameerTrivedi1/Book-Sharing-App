import { Suspense } from "react";
import { notFound } from "next/navigation";
import { hasLocale, type Locale } from "@/i18n/config";
import { getDictionary, type Dictionary } from "@/i18n/dictionaries";
import AuthCard from "@/components/AuthCard";
import { LoginForm } from "@/components/forms/AuthForms";
import { safeNextPath } from "@/lib/validation";

export default async function LoginPage({ params, searchParams }: PageProps<"/[lang]/login">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  const dict = await getDictionary(lang);
  return (
    <AuthCard title={dict.auth.loginTitle} subtitle={dict.auth.loginSubtitle}>
      <Suspense>
        <Form lang={lang} dict={dict} searchParams={searchParams} />
      </Suspense>
    </AuthCard>
  );
}

async function Form({
  lang,
  dict,
  searchParams,
}: {
  lang: Locale;
  dict: Dictionary;
  searchParams: PageProps<"/[lang]/login">["searchParams"];
}) {
  const query = await searchParams;
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  const next = one(query.next);
  return (
    <LoginForm
      lang={lang}
      t={dict.auth}
      next={next ? safeNextPath(next, "") : undefined}
      initialError={one(query.error)}
    />
  );
}
