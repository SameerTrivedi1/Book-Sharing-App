import { notFound } from "next/navigation";
import { hasLocale } from "@/i18n/config";
import { getDictionary } from "@/i18n/dictionaries";
import AuthCard from "@/components/AuthCard";
import AuthFinish from "@/components/forms/AuthFinish";

// Email links (confirm account, reset password) land here.
export default async function AuthFinishPage({ params }: PageProps<"/[lang]/auth-finish">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  const dict = await getDictionary(lang);
  return (
    <AuthCard title={dict.brand.name}>
      <AuthFinish lang={lang} t={dict.auth} />
    </AuthCard>
  );
}
