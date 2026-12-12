import { notFound } from "next/navigation";
import { hasLocale } from "@/i18n/config";
import { getDictionary } from "@/i18n/dictionaries";
import AuthCard from "@/components/AuthCard";
import { SignupForm } from "@/components/forms/AuthForms";

export default async function SignupPage({ params }: PageProps<"/[lang]/signup">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  const dict = await getDictionary(lang);
  return (
    <AuthCard title={dict.auth.signupTitle} subtitle={dict.auth.signupSubtitle}>
      <SignupForm lang={lang} t={dict.auth} />
    </AuthCard>
  );
}
