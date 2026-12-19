import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { hasLocale, type Locale } from "@/i18n/config";
import { getDictionary, type Dictionary } from "@/i18n/dictionaries";
import { getCurrentProfile } from "@/lib/auth";
import { logOut } from "@/app/actions/auth";
import AuthCard from "@/components/AuthCard";
import ProfileForm from "@/components/forms/ProfileForm";
import Link from "next/link";
import { quietButtonClass } from "@/components/PageShell";
import { CLEAN_RETURNS_FOR_HALF_DEPOSIT } from "@/lib/pricing";
import { fill } from "@/lib/format";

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
      <p className="mt-6 rounded-lg bg-brand-soft px-4 py-3 text-sm" data-testid="deposit-level">
        {profile.clean_returns >= CLEAN_RETURNS_FOR_HALF_DEPOSIT
          ? fill(dict.profile.depositHalf, { count: profile.clean_returns })
          : fill(dict.profile.depositFull, { count: profile.clean_returns, left: CLEAN_RETURNS_FOR_HALF_DEPOSIT - profile.clean_returns })}
      </p>
      <nav className="mt-6 grid gap-2 border-t border-line pt-6 sm:grid-cols-2">
        <Link href={`/${lang}/notifications`} className={quietButtonClass}>{dict.notify.title}</Link>
        <Link href={`/${lang}/my-books`} className={quietButtonClass}>{dict.nav.myBooks}</Link>
        <Link href={`/${lang}/books/new`} className={quietButtonClass}>{dict.nav.listBook}</Link>
        <Link href={`/${lang}/rentals`} className={quietButtonClass}>{dict.nav.myRentals}</Link>
        <Link href={`/${lang}/requests`} className={quietButtonClass}>{dict.nav.requests}</Link>
        {profile.is_admin ? (
          <>
            <Link href={`/${lang}/admin`} className={quietButtonClass + " sm:col-span-2 border-brand"}>{dict.dashboard.title}</Link>
            <Link href={`/${lang}/admin/books`} className={quietButtonClass}>{dict.nav.admin}</Link>
            <Link href={`/${lang}/admin/payments`} className={quietButtonClass}>{dict.nav.payments}</Link>
            <Link href={`/${lang}/admin/rentals`} className={quietButtonClass}>{dict.nav.returns}</Link>
          </>
        ) : null}
      </nav>
      <form action={logOut} className="mt-6 border-t border-line pt-6">
        <input type="hidden" name="lang" value={lang} />
        <button type="submit" className="w-full rounded-lg border border-line px-5 py-3 font-medium text-muted hover:text-ink">
          {dict.nav.logout}
        </button>
      </form>
    </>
  );
}
