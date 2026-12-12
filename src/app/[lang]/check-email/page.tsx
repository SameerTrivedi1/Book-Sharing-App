import Link from "next/link";
import { notFound } from "next/navigation";
import { hasLocale } from "@/i18n/config";
import { getDictionary } from "@/i18n/dictionaries";
import AuthCard from "@/components/AuthCard";

// Shown right after sign-up, while the person goes to open the confirmation email.
export default async function CheckEmailPage({ params }: PageProps<"/[lang]/check-email">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  const dict = await getDictionary(lang);
  const t = dict.confirm;
  return (
    <AuthCard title={t.checkTitle}>
      <div className="space-y-4">
        <div aria-hidden className="grid h-14 w-14 place-items-center rounded-full bg-brand-soft text-3xl">
          ✉️
        </div>
        <p role="status">{t.checkText}</p>
        <p className="text-sm text-muted">{t.checkAnyDevice}</p>
        <p className="text-sm">
          <Link href={`/${lang}/login`} className="font-medium text-brand-text underline-offset-2 hover:underline">
            {t.backToLogin}
          </Link>
        </p>
      </div>
    </AuthCard>
  );
}
