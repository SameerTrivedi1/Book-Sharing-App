import { notFound } from "next/navigation";
import { hasLocale } from "@/i18n/config";
import { getDictionary } from "@/i18n/dictionaries";
import AuthCard from "@/components/AuthCard";
import { ResetPasswordForm } from "@/components/forms/AuthForms";

// Reached from the link in the "reset your password" email, which logs the person in first.
export default async function ResetPasswordPage({ params }: PageProps<"/[lang]/reset-password">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  const dict = await getDictionary(lang);
  return (
    <AuthCard title={dict.auth.resetTitle}>
      <ResetPasswordForm lang={lang} t={dict.auth} />
    </AuthCard>
  );
}
