"use client";

import Link from "next/link";
import { useActionState, useId } from "react";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import {
  confirmFromEmail,
  logIn,
  logInWithGoogle,
  sendResetLink,
  setNewPassword,
  signUp,
  type FormState,
} from "@/app/actions/auth";
import Field, { inputClass } from "./Field";
import FormMessage from "./FormMessage";
import SubmitButton from "./SubmitButton";

type AuthText = Dictionary["auth"];
type Props = { lang: Locale; t: AuthText };

const errorText = (t: AuthText, key?: string) =>
  key ? (t.errors as Record<string, string>)[key] ?? t.errors.generic : undefined;

const linkClass = "font-medium text-brand-text underline-offset-2 hover:underline";

function GoogleButton({ lang, t, next }: Props & { next?: string }) {
  if (process.env.NEXT_PUBLIC_GOOGLE_LOGIN !== "true") return null;
  return (
    <>
      <form action={logInWithGoogle}>
        <input type="hidden" name="lang" value={lang} />
        <input type="hidden" name="next" value={next ?? ""} />
        <button
          type="submit"
          className="flex w-full items-center justify-center gap-3 rounded-lg border border-line bg-surface px-5 py-3 font-medium"
        >
          <svg viewBox="0 0 48 48" width="20" height="20" aria-hidden>
            <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3A12 12 0 1 1 24 12c3 0 5.8 1.1 7.9 3l5.7-5.7A20 20 0 1 0 44 24c0-1.2-.1-2.3-.4-3.5z" />
            <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8A12 12 0 0 1 24 12c3 0 5.8 1.1 7.9 3l5.7-5.7A20 20 0 0 0 6.3 14.7z" />
            <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2A12 12 0 0 1 12.7 28l-6.5 5A20 20 0 0 0 24 44z" />
            <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3a12 12 0 0 1-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.2-.1-2.3-.4-3.5z" />
          </svg>
          {t.google}
        </button>
      </form>
      <p className="my-5 flex items-center gap-3 text-sm text-muted before:h-px before:flex-1 before:bg-line after:h-px after:flex-1 after:bg-line">
        {t.or}
      </p>
    </>
  );
}

export function LoginForm({ lang, t, next, initialError }: Props & { next?: string; initialError?: string }) {
  const [state, action] = useActionState<FormState, FormData>(logIn, { error: initialError });
  // Unique ids, because Next.js keeps recently visited pages (hidden) on the page.
  const uid = useId();
  const emailError = errorText(t, state.fields?.email);
  return (
    <>
      <GoogleButton lang={lang} t={t} next={next} />
      <form action={action} className="space-y-4" noValidate>
        <input type="hidden" name="lang" value={lang} />
        <input type="hidden" name="next" value={next ?? ""} />
        {state.error ? <FormMessage kind="error">{errorText(t, state.error)!}</FormMessage> : null}
        <Field id={uid + "email"} label={t.email} error={emailError}>
          <input id={uid + "email"} name="email" type="email" autoComplete="email" required
            defaultValue={state.values?.email} aria-invalid={!!emailError} className={inputClass} />
        </Field>
        <Field id={uid + "password"} label={t.password}>
          <input id={uid + "password"} name="password" type="password" autoComplete="current-password" required className={inputClass} />
        </Field>
        <div className="text-right text-sm">
          <Link href={`/${lang}/forgot-password`} className={linkClass}>{t.forgot}</Link>
        </div>
        <SubmitButton label={t.loginButton} working={t.working} />
      </form>
      <p className="mt-6 text-center text-sm text-muted">
        {t.noAccount}{" "}
        <Link href={`/${lang}/signup`} className={linkClass}>{t.toSignup}</Link>
      </p>
    </>
  );
}

export function SignupForm({ lang, t }: Props) {
  const [state, action] = useActionState<FormState, FormData>(signUp, {});
  // Unique ids, because Next.js keeps recently visited pages (hidden) on the page.
  const uid = useId();
  const f = state.fields ?? {};
  return (
    <>
      <GoogleButton lang={lang} t={t} />
      <form action={action} className="space-y-4" noValidate>
        <input type="hidden" name="lang" value={lang} />
        {state.error ? <FormMessage kind="error">{errorText(t, state.error)!}</FormMessage> : null}
        <Field id={uid + "fullName"} label={t.name} error={errorText(t, f.fullName)}>
          <input id={uid + "fullName"} name="fullName" autoComplete="name" required maxLength={80}
            defaultValue={state.values?.fullName} aria-invalid={!!f.fullName} className={inputClass} />
        </Field>
        <Field id={uid + "email"} label={t.email} error={errorText(t, f.email)}>
          <input id={uid + "email"} name="email" type="email" autoComplete="email" required
            defaultValue={state.values?.email} aria-invalid={!!f.email} className={inputClass} />
        </Field>
        <Field id={uid + "password"} label={t.password} hint={t.passwordHint} error={errorText(t, f.password)}>
          <input id={uid + "password"} name="password" type="password" autoComplete="new-password" required minLength={8}
            aria-invalid={!!f.password} className={inputClass} />
        </Field>
        <SubmitButton label={t.signupButton} working={t.working} />
      </form>
      <p className="mt-6 text-center text-sm text-muted">
        {t.haveAccount}{" "}
        <Link href={`/${lang}/login`} className={linkClass}>{t.toLogin}</Link>
      </p>
    </>
  );
}

export function ForgotPasswordForm({ lang, t }: Props) {
  const [state, action] = useActionState<FormState, FormData>(sendResetLink, {});
  // Unique ids, because Next.js keeps recently visited pages (hidden) on the page.
  const uid = useId();
  if (state.done === "linkSent") return <FormMessage kind="success">{t.linkSent}</FormMessage>;
  const emailError = errorText(t, state.fields?.email);
  return (
    <form action={action} className="space-y-4" noValidate>
      <input type="hidden" name="lang" value={lang} />
      {state.error ? <FormMessage kind="error">{errorText(t, state.error)!}</FormMessage> : null}
      <Field id={uid + "email"} label={t.email} error={emailError}>
        <input id={uid + "email"} name="email" type="email" autoComplete="email" required
          defaultValue={state.values?.email} aria-invalid={!!emailError} className={inputClass} />
      </Field>
      <SubmitButton label={t.sendLink} working={t.working} />
      <p className="text-center text-sm">
        <Link href={`/${lang}/login`} className={linkClass}>{t.toLogin}</Link>
      </p>
    </form>
  );
}

export function ResetPasswordForm({ lang, t }: Props) {
  const [state, action] = useActionState<FormState, FormData>(setNewPassword, {});
  // Unique ids, because Next.js keeps recently visited pages (hidden) on the page.
  const uid = useId();
  const passwordError = errorText(t, state.fields?.password);
  return (
    <form action={action} className="space-y-4" noValidate>
      <input type="hidden" name="lang" value={lang} />
      {state.error ? <FormMessage kind="error">{errorText(t, state.error)!}</FormMessage> : null}
      <Field id={uid + "password"} label={t.newPassword} hint={t.passwordHint} error={passwordError}>
        <input id={uid + "password"} name="password" type="password" autoComplete="new-password" required minLength={8}
          aria-invalid={!!passwordError} className={inputClass} />
      </Field>
      <SubmitButton label={t.savePassword} working={t.working} />
    </form>
  );
}

export function ConfirmEmailForm({
  lang,
  t,
  tokenHash,
  type,
  buttonLabel,
}: Props & { tokenHash: string; type: string; buttonLabel: string }) {
  const [state, action] = useActionState<FormState, FormData>(
    confirmFromEmail,
    tokenHash ? {} : { error: "linkExpired" },
  );
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="lang" value={lang} />
      <input type="hidden" name="token_hash" value={tokenHash} />
      <input type="hidden" name="type" value={type} />
      {state.error ? <FormMessage kind="error">{errorText(t, state.error)!}</FormMessage> : null}
      {state.error === "linkExpired" ? (
        <p className="text-center text-sm">
          <Link href={`/${lang}/${type === "recovery" ? "forgot-password" : "login"}`} className={linkClass}>
            {type === "recovery" ? t.sendLink : t.toLogin}
          </Link>
        </p>
      ) : (
        <SubmitButton label={buttonLabel} working={t.working} />
      )}
    </form>
  );
}
