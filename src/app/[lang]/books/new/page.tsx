import { Suspense } from "react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { hasLocale, type Locale } from "@/i18n/config";
import { getDictionary, type Dictionary } from "@/i18n/dictionaries";
import { getCurrentProfile } from "@/lib/auth";
import AuthCard from "@/components/AuthCard";
import BookForm from "@/components/forms/BookForm";
import FormMessage from "@/components/forms/FormMessage";
import { buttonClass } from "@/components/PageShell";

export default async function NewBookPage({ params }: PageProps<"/[lang]/books/new">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  const dict = await getDictionary(lang);
  return (
    <AuthCard title={dict.books.newTitle} subtitle={dict.books.newSubtitle}>
      <Suspense fallback={<p className="text-muted">{dict.auth.working}</p>}>
        <NewBookContent lang={lang} dict={dict} />
      </Suspense>
    </AuthCard>
  );
}

async function NewBookContent({ lang, dict }: { lang: Locale; dict: Dictionary }) {
  const profile = await getCurrentProfile();
  if (!profile) redirect(`/${lang}/login?next=/${lang}/books/new`);
  if (!profile.area || !profile.phone) {
    return (
      <div className="space-y-4">
        <FormMessage kind="error">{dict.books.profileIncomplete}</FormMessage>
        <Link href={`/${lang}/profile`} className={buttonClass + " w-full"}>
          {dict.books.goToProfile}
        </Link>
      </div>
    );
  }
  return <BookForm lang={lang} dict={dict} userId={profile.id} />;
}
