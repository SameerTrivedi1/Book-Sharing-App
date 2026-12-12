"use server";

import { redirect } from "next/navigation";
import { hasLocale, type Locale } from "@/i18n/config";
import { createClient } from "@/lib/supabase/server";
import {
  authErrorKey,
  checkEmail,
  checkName,
  checkPassword,
  checkProfile,
  safeNextPath,
  type FieldErrors,
} from "@/lib/validation";

// What a form gets back after it is sent.
export type FormState = {
  error?: string; // a message for the whole form
  fields?: FieldErrors; // a message per field
  done?: "checkEmail" | "linkSent" | "saved";
  values?: Record<string, string>; // what the person typed, to refill the form
};

const siteUrl = () => process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";

function readLang(formData: FormData): Locale {
  const lang = String(formData.get("lang") ?? "");
  return hasLocale(lang) ? lang : "en";
}

const text = (formData: FormData, key: string) => String(formData.get(key) ?? "");

export async function signUp(_prev: FormState, formData: FormData): Promise<FormState> {
  const lang = readLang(formData);
  const fullName = text(formData, "fullName");
  const email = text(formData, "email").trim();
  const password = text(formData, "password");
  const values = { fullName, email };

  const fields: FieldErrors = {};
  const nameError = checkName(fullName);
  const emailError = checkEmail(email);
  const passwordError = checkPassword(password);
  if (nameError) fields.fullName = nameError;
  if (emailError) fields.email = emailError;
  if (passwordError) fields.password = passwordError;
  if (Object.keys(fields).length) return { fields, values };

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: { full_name: fullName.trim(), language: lang },
      emailRedirectTo: `${siteUrl()}/auth/callback?next=${encodeURIComponent(`/${lang}/profile?welcome=1`)}`,
    },
  });
  if (error) return { error: authErrorKey(error), values };
  // With email confirmation on, Supabase answers an already-used email with an
  // empty account instead of an error (and sends no email).
  if (data.user && data.user.identities?.length === 0) return { error: "emailTaken", values };

  // If email confirmation is switched off, the person is logged in straight away.
  if (data.session) redirect(`/${lang}/profile?welcome=1`);
  redirect(`/${lang}/check-email`);
}

/**
 * Runs when someone taps the button on the page an email link opens.
 * Checks the one-time code from the email, which logs them in, then sends them on.
 * Works in any browser, so it doesn't matter where the email is opened.
 */
export async function confirmFromEmail(_prev: FormState, formData: FormData): Promise<FormState> {
  const lang = readLang(formData);
  const tokenHash = text(formData, "token_hash");
  const type = text(formData, "type") === "recovery" ? "recovery" : "email";
  if (!tokenHash) return { error: "linkExpired" };

  const supabase = await createClient();
  const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type });
  if (error) return { error: authErrorKey(error) === "tooMany" ? "tooMany" : "linkExpired" };

  redirect(type === "recovery" ? `/${lang}/reset-password` : `/${lang}/profile?welcome=1`);
}

export async function logIn(_prev: FormState, formData: FormData): Promise<FormState> {
  const lang = readLang(formData);
  const email = text(formData, "email").trim();
  const password = text(formData, "password");
  const values = { email };

  const emailError = checkEmail(email);
  if (emailError) return { fields: { email: emailError }, values };
  if (!password) return { error: "badLogin", values };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) return { error: authErrorKey(error), values };

  redirect(safeNextPath(text(formData, "next"), `/${lang}`));
}

export async function logInWithGoogle(formData: FormData) {
  const lang = readLang(formData);
  const next = safeNextPath(text(formData, "next"), `/${lang}/profile`);
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: `${siteUrl()}/auth/callback?next=${encodeURIComponent(next)}` },
  });
  if (error || !data.url) redirect(`/${lang}/login?error=generic`);
  redirect(data.url);
}

export async function logOut(formData: FormData) {
  const lang = readLang(formData);
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect(`/${lang}`);
}

export async function sendResetLink(_prev: FormState, formData: FormData): Promise<FormState> {
  const lang = readLang(formData);
  const email = text(formData, "email").trim();
  const emailError = checkEmail(email);
  if (emailError) return { fields: { email: emailError }, values: { email } };

  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${siteUrl()}/auth/callback?next=${encodeURIComponent(`/${lang}/reset-password`)}`,
  });
  // Too many requests is worth telling; otherwise never reveal whether the email has an account.
  if (error && authErrorKey(error) === "tooMany") return { error: "tooMany", values: { email } };
  return { done: "linkSent" };
}

export async function setNewPassword(_prev: FormState, formData: FormData): Promise<FormState> {
  const lang = readLang(formData);
  const password = text(formData, "password");
  const passwordError = checkPassword(password);
  if (passwordError) return { fields: { password: passwordError } };

  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return { error: "linkExpired" };
  const { error } = await supabase.auth.updateUser({ password });
  if (error) {
    // Supabase refuses a "new" password that is the same as the old one.
    if (error.code === "same_password") redirect(`/${lang}/profile?password=1`);
    return { error: authErrorKey(error) };
  }
  redirect(`/${lang}/profile?password=1`);
}

export async function saveProfile(_prev: FormState, formData: FormData): Promise<FormState> {
  const lang = readLang(formData);
  const input = {
    fullName: text(formData, "fullName"),
    area: text(formData, "area"),
    phone: text(formData, "phone"),
    language: text(formData, "language"),
  };
  const checked = checkProfile(input);
  if (!checked.ok) return { fields: checked.errors, values: input };

  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) redirect(`/${lang}/login?next=/${lang}/profile`);

  const { error } = await supabase.from("profiles").update(checked.value).eq("id", data.user.id);
  if (error) return { error: "generic", values: input };

  // Switching the preferred language also switches the site to it.
  if (checked.value.language !== lang) redirect(`/${checked.value.language}/profile?saved=1`);
  return { done: "saved", values: { ...input, phone: checked.value.phone ?? "" } };
}
