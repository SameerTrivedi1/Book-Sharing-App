import { notFound } from "next/navigation";
import { hasLocale } from "@/i18n/config";
import { getDictionary } from "@/i18n/dictionaries";
import AuthCard from "@/components/AuthCard";
import { ForgotPasswordForm } from "@/components/forms/AuthForms";

export default async function ForgotPasswordPage({ params }: PageProps<"/[lang]/forgot-password">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  const dict = await getDictionary(lang);
  return (
    <AuthCard title={dict.auth.forgotTitle} subtitle={dict.auth.forgotSubtitle}>
      <ForgotPasswordForm lang={lang} t={dict.auth} />
    </AuthCard>
  );
}
