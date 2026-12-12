import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { hasLocale, type Locale } from "@/i18n/config";
import { getDictionary, type Dictionary } from "@/i18n/dictionaries";
import { getCurrentProfile } from "@/lib/auth";
import { logOut } from "@/app/actions/auth";
import AuthCard from "@/components/AuthCard";
import ProfileForm from "@/components/forms/ProfileForm";

export default async function ProfilePage({ params, searchParams }: PageProps<"/[lang]/profile">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  const dict = await getDictionary(lang);
  return (
    <AuthCard title={dict.profile.title} subtitle={dict.profile.subtitle}>
      <Suspense fallback={<p className="text-muted">{dict.auth.working}</p>}>
        <ProfileContent lang={lang} dict={dict} searchParams={searchParams} />
      </Suspense>
    </AuthCard>
  );
}

async function ProfileContent({
  lang,
  dict,
  searchParams,
}: {
  lang: Locale;
  dict: Dictionary;
  searchParams: PageProps<"/[lang]/profile">["searchParams"];
}) {
  const profile = await getCurrentProfile();
  if (!profile) redirect(`/${lang}/login?next=/${lang}/profile`);

  const query = await searchParams;
  const notice = query.welcome
    ? dict.profile.welcome
    : query.password
      ? dict.profile.passwordUpdated
      : query.saved
        ? dict.profile.saved
        : undefined;

  return (
    <>
      <ProfileForm lang={lang} dict={dict} profile={profile} notice={notice} />
      <form action={logOut} className="mt-6 border-t border-line pt-6">
        <input type="hidden" name="lang" value={lang} />
        <button type="submit" className="w-full rounded-lg border border-line px-5 py-3 font-medium text-muted hover:text-ink">
          {dict.nav.logout}
        </button>
      </form>
    </>
  );
}
